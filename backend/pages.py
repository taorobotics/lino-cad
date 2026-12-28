"""Browser worker entry point. No server, environment key or shared project state."""
import json
import sys
from urllib.parse import parse_qs

from pydantic import ValidationError

from . import geometry as cad
from .ai import API_KEY, MODEL_ID, Model, reconcile
from .commands import Chat, OperationRequest, PlanData, execute, parse_op, present
from .local_intent import parse_local


def customer(access):
    if not isinstance(access, dict):
        raise ValueError("请先接入自己的 API。")
    provider, key, name = access.get("provider"), access.get("key"), access.get("model")
    if not isinstance(key, str) or not API_KEY.fullmatch(key):
        raise ValueError("请填写当前服务商的 API 密钥。")
    if not isinstance(name, str) or not MODEL_ID.fullmatch(name):
        raise ValueError("请检查模型 ID。")
    if key in name or name.lower().startswith("sk-"):
        raise ValueError("模型 ID 不能填写密钥。")
    if provider == "custom":
        if sys.platform != "emscripten":
            raise ValueError("请在浏览器中使用自定义服务。")
    elif "baseUrl" in access:
        raise ValueError("预设服务商不支持自定义地址。")
    return Model(key=key, name=name, provider=provider, base_url=access.get("baseUrl"))


async def route(path, body, upload, access):
    endpoint, _, query = path.partition("?")
    if endpoint == "check":
        return await customer(access).check()
    if endpoint == "reference":
        from .reference import analyze_dxf
        return analyze_dxf(upload)
    if endpoint == "trace/export":
        from .trace_export import export_dxf
        return export_dxf(body)
    if endpoint == "trace/studio":
        from . import trace_studio
        return trace_studio.present(*trace_studio.build(body))
    if endpoint in {"trace/preview", "trace/run"}:
        from . import trace_input, trace
        # PDF.js already rasterized the requested page to a single PNG.
        if endpoint == "trace/preview":
            return trace_input.preview(upload, 1)
        params = {k: v[0] for k, v in parse_qs(query).items()}
        client = customer(access) if params.get("ai") == "1" else None
        info, marked = trace.prepare(upload, 1, params["box"], int(params["mm"]),
                                     float(params["span"]), bool(client))
        labels = {}
        if client and marked:
            from .trace_ai import classify
            labels = await classify(client, info[-1], marked)
        return trace.finish(info, labels, client.name if client else "")

    schema = {"plan": OperationRequest, "chat": Chat, "render": PlanData, "export": PlanData}[endpoint]
    data = schema.model_validate(body)
    plan = data.plan
    restored = None
    if plan and plan.get("kind") == "trace":
        from . import trace_studio
        restored = trace_studio.check(plan)
    elif plan is not None:
        cad.validate_plan(plan)
    if endpoint == "render":
        return trace_studio.present(*restored) if restored else present(plan)
    if endpoint == "export":
        return trace_studio.export(*restored) if restored else cad.export_dxf(plan)
    if endpoint == "plan":
        return execute(data.command, plan, restored)

    args = (data.message, restored[0] if restored else plan, data.selected,
            [t.model_dump() for t in data.history])
    if data.mode == "local":
        raw, adjusted, source = parse_local(*args), False, "本地指令"
    else:
        client = customer(access)
        proposal = await client.propose(*args, locale=data.locale)
        raw, adjusted = reconcile(proposal, *args)
        source = client.source
    result = execute(parse_op.validate_python(raw), plan, restored)
    return {**result, "source": source, "adjusted": adjusted}


async def dispatch(path, payload, file, credential):
    """Only validated results and friendly errors cross the worker boundary."""
    try:
        result = await route(path, json.loads(payload), bytes(file.to_py()) if file is not None else None,
                             json.loads(credential))
        if isinstance(result, bytes):
            return result
        return json.dumps({"value": result}, ensure_ascii=False, allow_nan=False)
    except ValidationError:
        reason = "请求参数无效，请检查输入的名称、尺寸和单位。"
    except (ValueError, RuntimeError) as exc:
        reason = str(exc)
    return json.dumps({"error": reason}, ensure_ascii=False)
