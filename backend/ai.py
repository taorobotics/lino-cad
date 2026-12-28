"""Server and browser model adapter. Provider responses are data, never code."""
from __future__ import annotations

import asyncio
import json
import os
from pathlib import Path
import re
import sys

from .local_intent import TRACE_HELP, parse_local

REPLY_LANGUAGES = {"zh": "简体中文", "zh-Hant": "繁体中文", "en": "英语", "ja": "日语"}

SYSTEM = """你是 Lino CAD 的户型设计助手。只输出单个 JSON 对象。你只能提议操作，由软件绘图和校验。
可以返回以下格式之一，数值均为整数毫米。1米=1000毫米，1厘米=10毫米。
1 新建单层户型 {"op":"create","width":12000,"depth":8000,"bedrooms":2,"bathrooms":1,"study":false}。width 为总开间，depth 为总进深，含厨房和一个客餐厅。卧室1至3间，不含书房，卫生间1至2间。没有开间进深或总面积先询问尺寸。面积可以按约1.4宽深比估算。
2 移门 {"op":"move_door","target":"D03","delta":300}。向右为正，左为负。只可沿水平墙移动。必须有距离单位、方向、唯一门号，缺失就追问。可以使用选中对象。
3 修改门洞宽度 {"op":"resize_door","target":"D02","width":850}。左边固定。
4 改房名 {"op":"rename_room","target":"R02","name":"阅读室"}。name 为新房名，不超过8个字。
5 标注 {"op":"annotate"}。所有尺寸标注由系统自动计算。
6 问答、追问、拒绝 {"op":"reply","text":"简短回答"}。回答当前户型相关问题时以实际项目数据为准。不能拆墙、识别上传旧图或提供结构安全结论。没有精确匹配的对象或要求多项操作时，请用户明确单个对象和操作。不要臆造已经执行或已保存的结果。
最近对话仅供指代消解。以最新要求为准。不要输出 Markdown 或思考过程。"""


TRACE_SYSTEM = """你是 Lino CAD 还原图助手。图纸已经标定，坐标原点在左上，所有数值以毫米计。只输出一个 JSON 对象。
这张图提供图幅宽深、门和可编辑家具，没有房间名或面积。禁止创建户型、修改房名、按房名或方位猜门、改变墙窗或给出结构安全结论。
一次只操作一个现有对象。改门时明确门号优先，否则可使用选中门。坐标 x、y 是门洞中心。axis=x 的门沿横墙左负右正，axis=y 沿竖墙上负下正。left、right 分别是负向和正向可移量。改宽固定负向端，沿正向伸缩，不超过 maxWidth。
1 移动门 {"op":"move_door","target":"D01","delta":-150}。只按明确方向和相对距离移动。
2 调整洞宽 {"op":"resize_door","target":"D03","width":750}。width 为调整后的总宽度。
3 打开标注 {"op":"annotate"}。
4 移动家具 {"op":"move_furniture","target":"F01","dx":300,"dz":0}。右正左负，下正上负，未指定的轴填 0。家具 x,z 为左上角坐标，w,d 为当前宽深。按编号、当前选中、唯一品类或明确位置定位。第几张床按清单中的床依次计数。左上角指中心靠左且靠上的物件。地毯不可编辑。
5 旋转家具 {"op":"rotate_furniture","target":"F01","turns":1}。turns 是相对转动量，顺时针90度为1，逆时针90度为-1，调头为2。“换个方向”或只说转90度默认顺时针。
6 问答或追问 {"op":"reply","text":"简短回答"}。不明确的对象、错误方向、缺少距离单位、多个动作或不支持的要求必须追问或拒绝。疑问句只回答，不能修改。不得声称已经完成编辑。
1 厘米等于 10 毫米，1 米等于 1000 毫米。只返回整数毫米。"""


def model_input(message, plan, selected, history):
    info = None
    if plan and plan.get("kind") == "trace":
        fields = ("id", "name", "axis", "x", "y", "left", "width", "right", "maxWidth")
        info = {"width": plan["width"], "depth": plan["depth"],
                "doors": [{k: door[k] for k in fields} for door in plan["doors"]]}
        furniture = [i for i in plan.get("furniture", []) if i["kind"] != "rug"]
        if furniture:
            fields = ("id", "name", "kind", "x", "z", "w", "d", "turn")
            info["furniture"] = [{k: item[k] for k in fields} for item in furniture]
        if not any(obj["id"] == selected for obj in info["doors"] + furniture):
            selected = None
        # Imported filenames and source content may occur in earlier UI messages.
        history = []
    elif plan:
        info = {k: plan[k] for k in ("width", "depth", "bedrooms", "bathrooms", "study")}
        info["rooms"] = [{k: room[k] for k in ("id", "name", "area", "w", "h")} for room in plan["rooms"]]
        info["doors"] = [{k: door[k] for k in ("id", "name", "left", "width", "right")} for door in plan["doors"]]
    return json.dumps({"当前户型": info, "选中": selected, "最近对话": history[-4:], "用户要求": message},
                      ensure_ascii=False, separators=(",", ":"))


def _deepseek_key():
    value = os.getenv("DEEPSEEK_API_KEY", "").strip()
    if value:
        return value
    try:
        settings = (Path.home()/".deepseek"/"secrets"/"secrets.json").read_text(encoding="utf-8-sig")
        key = json.loads(settings)["entries"]["deepseek"]
        return key.strip() if isinstance(key, str) else ""
    except (OSError, ValueError, TypeError, KeyError):
        return ""


PRESETS = json.loads(Path(__file__).with_name("providers.json").read_text(encoding="utf-8"))
PROVIDERS = {code: entry["base"] for code, entry in PRESETS.items()}
DEFAULT_MODELS = {code: entry["models"][0] for code, entry in PRESETS.items()}
REQUEST_LIMIT = asyncio.Semaphore(8)
API_KEY = re.compile(r"[!-~]{8,512}")
MODEL_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}")
_BASE_URL = re.compile(r"https://([A-Za-z0-9.-]+)(?::([1-9][0-9]{0,4}))?((?:/[A-Za-z0-9._~-]+)*)/?")
_HOST_LABEL = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?")


def custom_base_url(value, key=""):
    """Accept only unambiguous HTTPS domain URLs shared by fetch and httpx."""
    invalid = "请填写有效的 HTTPS 服务地址，不要包含密钥、账号、查询参数或片段。"
    match = _BASE_URL.fullmatch(value) if isinstance(value, str) and len(value) <= 512 else None
    if not match:
        raise ValueError(invalid)
    host, port, path = match.groups()
    labels = host.split(".")
    if (len(host) > 253 or len(labels) < 2 or not all(_HOST_LABEL.fullmatch(s) for s in labels)
            or not labels[-1][0].isalpha() or (port and int(port) > 65535)
            or any(s in (".", "..") for s in path.split("/"))
            or any(s.lower().startswith("sk-") for s in labels + path.split("/"))
            or (key and key in value)):
        raise ValueError(invalid)
    return value.rstrip("/")


class ProviderError(RuntimeError):
    def __init__(self, status):
        self.status = status
        super().__init__(_request_error(status))


async def _browser_request(url, headers, body, timeout):
    from js import globalThis
    from pyodide.http import pyfetch

    signal = getattr(globalThis, "linoSignal", None)

    async def fetch():
        options = dict(method="GET", headers=headers, signal=signal, credentials="omit",
                       cache="no-store", redirect="error", referrerPolicy="no-referrer")
        if body is not None:
            options.update(method="POST", body=json.dumps(body, ensure_ascii=False),
                           headers={**headers, "Content-Type": "application/json"})
        response = await pyfetch(url, **options)
        return response.status, await response.text() if response.ok else ""

    try:
        # Pyodide aborts fetch when the task is cancelled, also during body reads.
        return await asyncio.wait_for(fetch(), timeout)
    except TimeoutError:
        raise RuntimeError("服务商响应超时，请稍后重试或改用本地自托管服务。") from None
    except Exception:
        if getattr(signal, "aborted", False):
            raise RuntimeError("请求已取消。") from None
        raise RuntimeError("浏览器无法连接服务商，请检查网络和跨域访问（CORS）设置，或改用本地自托管服务。") from None


class Model:
    def __init__(self, *, key: str | None = None, provider: str = "deepseek", name: str | None = None,
                 base_url: str | None = None):
        if not isinstance(provider, str) or (provider not in PROVIDERS and provider != "custom"):
            raise ValueError("请选择支持的 API 服务商。")
        self.provider = provider
        if provider == "custom":
            if not name:
                raise ValueError("请检查模型 ID。")
            self.base = custom_base_url(base_url, key)
        else:
            if base_url is not None:
                raise ValueError("预设服务商不支持自定义地址。")
            self.base = PROVIDERS[provider]
        if sys.platform == "emscripten":
            key = key or ""
        elif key is None:
            if provider != "deepseek":
                raise ValueError("必须提供对应服务商的 API 密钥。")
            key = _deepseek_key()
            name = os.getenv("DEEPSEEK_MODEL")
        self.key = key
        self.name = name or DEFAULT_MODELS[provider]
        self.ready = bool(self.key)
        self.device = "external" if self.ready else "none"
        self.limit = REQUEST_LIMIT

    @property
    def source(self):
        if self.provider == "deepseek":
            return self.name
        title = "Custom" if self.provider == "custom" else PRESETS[self.provider]["name"]
        return f"{title} · {self.name}"

    async def _request(self, *, body=None, timeout):
        """Use the two fixed API paths. Never expose raw provider errors."""
        if not self.ready:
            raise RuntimeError("请先提供当前服务商的 API 密钥。")
        path = "/models" if body is None else "/chat/completions"
        async with self.limit:
            if sys.platform == "emscripten":
                url = PROVIDERS.get(self.provider, self.base) + path
                status, text = await _browser_request(url, self.headers, body, timeout)
            else:
                import httpx
                try:
                    async with httpx.AsyncClient(timeout=timeout, trust_env=False, follow_redirects=False) as client:
                        if body is None:
                            response = await client.get(self.base + path, headers=self.headers)
                        else:
                            response = await client.post(self.base + path, json=body, headers=self.headers)
                        status, text = response.status_code, response.text
                except (httpx.HTTPError, UnicodeError, ValueError):
                    raise RuntimeError(_request_error()) from None
        if not 200 <= status < 300:
            raise ProviderError(status)
        try:
            return json.loads(text)
        except (ValueError, TypeError, RecursionError):
            raise RuntimeError(_request_error()) from None

    async def check(self):
        """Probe the selected provider's model list without sending a chat turn."""
        response = await self._request(timeout=15)
        models = response.get("data") if isinstance(response, dict) else None
        if not isinstance(models, list):
            raise RuntimeError(_request_error())
        return {"listed": any(isinstance(m, dict) and m.get("id") == self.name for m in models)}

    @property
    def headers(self):
        return {"Authorization": "Bearer " + self.key}

    def status(self):
        return {"enabled": self.ready, "name": self.name, "device": self.device, "loading": False}

    async def propose(self, message, plan, selected, history, locale="zh"):
        if not self.status()["enabled"]:
            raise RuntimeError("模型未就绪，请检查模型配置或切换到本地指令。")
        task = model_input(message, plan, selected, history)
        system = TRACE_SYSTEM if plan and plan.get("kind") == "trace" else SYSTEM
        system += (f"\n语言设置仅适用于 reply.text，请用{REPLY_LANGUAGES[locale]}简短回答。"
                   "保持 JSON 字段名、操作名、对象编号和用户指定的名称原样。")
        body = {"model": self.name, "messages": [{"role": "system", "content": system},
                {"role": "user", "content": task}], "max_tokens": 1024,
                "response_format": {"type": "json_object"}}
        if self.provider == "deepseek":
            body.update(temperature=0, max_tokens=380, thinking={"type": "disabled"})
        try:
            response = await self._request(body=body, timeout=55)
        except ProviderError as exc:
            if exc.status not in (400, 422):
                raise
            body.pop("response_format")
            response = await self._request(body=body, timeout=55)
        try:
            raw = response["choices"][0]["message"]["content"].strip()
            raw = re.sub(r"^<think>.*?</think>", "", raw, flags=re.S).strip()
            res = json.loads(raw.removeprefix("```json").removeprefix("```").removesuffix("```").strip())
            if (not isinstance(res, dict) or not isinstance(res.get("op"), str)
                    or self.key in raw or self.key in json.dumps(res, ensure_ascii=False)):
                raise ValueError()
            return res
        except (AttributeError, ValueError, IndexError, TypeError, KeyError, RecursionError):
            raise RuntimeError("模型未返回有效操作，图纸保持不变。请换个说法重试。") from None


def _request_error(code=None):
    if code is not None:
        if code in (401, 403):
            return "服务商未接受密钥，请检查服务商、密钥和模型权限。"
        if code == 402:
            return "服务商账户余额不足。可切换到规则模式继续绘图。"
        if code == 429:
            return "服务商请求频率或用量受限，请稍后重试。"
        return f"服务商请求失败（HTTP {code}），请核对模型名称和权限。"
    return "未能连接服务商或响应无效，请稍后重试。"


def reconcile(proposal, message, plan, selected, history):
    """Protect explicit dimensions and targets from model transcription errors."""
    exact = parse_local(message, plan, selected, history)
    if plan and plan.get("kind") == "trace":
        # Imported geometry cannot be replaced by a template. Apply only commands
        # whose complete target, direction and measurement are locally verifiable.
        if exact.get("text") == TRACE_HELP and proposal.get("op") == "reply":
            return proposal, False
        return exact, exact != proposal
    if exact["op"] != "reply":
        if proposal.get("op") == exact["op"] and all(proposal.get(k) == v for k, v in exact.items()):
            return proposal, False
        return exact, True
    note = exact.get("text", "")
    if note.startswith(("请补充", "请指定", "请提供", "数值过大", "已停止", "没有改动", "请用正数")):
        return exact, True
    if proposal["op"] in {"move_door", "resize_door"} and not re.search(
        r"毫米|公分|厘米|分米|米|mm|cm|\d\s*m\b", message, re.I
    ):
        return {"op":"reply","text":"请补充要调整的距离或宽度，并写明毫米、厘米或米。"}, True
    if proposal["op"] == "create" and not re.search(r"\d|[一二三四五六七八九十百]",message):
        return {"op":"reply","text":"请补充开间和进深，或提供户型总面积。"}, True
    if proposal["op"] != "reply" and re.search(r"多大|多宽|多少|[？?]|为什么|建议|怎么|能否|如何",message):
        return exact, True
    return proposal, False
