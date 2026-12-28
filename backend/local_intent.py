"""Offline, deterministic Chinese drafting commands. No network calls or mutations."""
from __future__ import annotations

import math
import re
import unicodedata
from decimal import Decimal


_NUM = r"(?:\d+(?:\.\d+)?|\.\d+)"
_UNIT = r"(?:毫米|公分|厘米|分米|公尺|米|mm|cm|dm|m(?![m2]))"
_FACTOR = {"mm": 1, "毫米": 1, "cm": 10, "公分": 10, "厘米": 10,
           "dm": 100, "分米": 100, "m": 1000, "米": 1000, "公尺": 1000}
_DIGITS = str.maketrans("零〇一二两三四五六七八九", "001223456789")
_SCALES = {"十": 10, "百": 100, "千": 1000, "万": 10000}
_CN = r"[零〇一二两三四五六七八九十百千万]+"
_AREA = rf"({_NUM})(?:平方米|平米|平方|平|㎡|m2)"
_PAIR = rf"({_NUM})({_UNIT})?(?:[xX×*]|乘以?)({_NUM})({_UNIT})?"
_MOVE = r"移动?|平移|挪动?|偏移|往[左右上下]|向[左右上下]"
_WIDTH = r"(?:洞口|门洞|门|开口|净)宽|宽度|调宽|改宽|加宽|变宽|缩窄|改窄"
_RENAME = r"改名为?|更名为?|重命名为?|名字?改(?:成|为)|改叫|命名为|改成|改为|改作|改做"
_COUNT = r"(\d+)个?(?:间)?(?:卧室|卧|居室|居|房间|房(?!间名)|室)"
_BATH = r"(\d+)个?(?:间)?(?:卫生间|卫浴|洗手间|卫)"
_NEW = r"画|绘制|生成|设计|做一?[个套张]|创建|新建|布局|规划|来一?[个套张]"
_ANNOTATE = r"标注|标(?:出|上|好|齐)?.{0,8}(?:尺寸|面积)|尺寸线|尺寸链|尺寸标记"


def _reply(text: str) -> dict:
    return {"op": "reply", "text": text}


def _decline(reason: str) -> dict:
    # The model adapter recognises this prefix and cannot override the refusal.
    return _reply("没有改动图纸。" + reason)


def _cn_number(match: re.Match) -> str:
    """Handle e.g. 一万二千、三百、两千零五十 and 三点五."""
    number, _, decimal = match[0].translate(_DIGITS).partition("点")
    if not number.isdigit():
        total = pending = 0
        for char in number:
            if char in _SCALES:
                total += (pending or 1) * _SCALES[char]
                pending = 0
            else:
                pending = pending * 10 + int(char)
        # 一千七 is 1700, but 一千零七 is 1007.
        if pending and number[-2] in "百千万":
            pending *= _SCALES[number[-2]] // 10
        number = str(total + pending)
    return number + ("." + decimal if decimal else "")


def _normalise(text: str) -> str:
    text = unicodedata.normalize("NFKC", text.replace("㎡", "平方米").replace("m²", "平方米"))
    # Keep "12×8 两室" distinct from "12×82室", and "8m 两室" from "8m²".
    room = r"(?=[一二两三四五六七八九十\d]+[个间室居卧房卫厅])"
    text = re.sub(r"(?<=[\dmM])\s+" + room, ",", text)
    text = re.sub(r"(?<=[\dmM])(?=[一二两三四五六七八九十])" + room, ",", text)
    text = re.sub(r"([dDrR]\d+)\s+(?=\d)", r"\1,", text)
    text = re.sub(r"\s+", "", text)
    text = re.sub(r"(?<=\d),(?=\d{3}(?!\d))", "", text)
    text = text.replace("半米", "0.5米").replace("双卫", "两卫")
    text = re.sub(_CN + r"(?:点[零〇一二两三四五六七八九]+)?"
                  r"(?=毫|厘|公|分米|米|平|个|间|套|卫|室|居|卧|房|厅|[mM]|乘|×)", _cn_number, text)
    # 一米二、1米8. Do not absorb the following room count ("进深8米3室").
    return re.sub(r"(\d+)米([零一二两三四五六七八九\d]{1,2})(?=$|[，,。;；、×xX*乘的])",
                  lambda m: f"{m[1]}.{m[2].translate(_DIGITS)}米", text)


def _mm(value: str, unit: str | None) -> int:
    # Unqualified plan dimensions conventionally use metres or millimetres.
    n = Decimal(value)
    return round(n * (_FACTOR[unit.lower()] if unit else 1000 if n < 100 else 1))


def _dimensions(text: str) -> tuple[int | None, int | None, float | None]:
    area = re.search(_AREA, text, re.I)
    width = depth = None
    pair = re.search(_PAIR, text, re.I)
    if pair:
        width = _mm(pair[1], pair[2] or pair[4])
        depth = _mm(pair[3], pair[4] or pair[2])
    else:
        length = None
        for key, value, unit in re.findall(
            rf"(?<![门洞窗墙])(开间|面宽|宽度?|东西|长|进深|深度?|南北)(?:向|为|是|约|:)?({_NUM})({_UNIT})?",
            text, re.I,
        ):
            if key == "长":
                length = _mm(value, unit)
            elif key in ("进深", "深度", "深", "南北"):
                depth = _mm(value, unit)
            else:
                width = _mm(value, unit)
        if length is not None:
            if depth is None:
                depth = width
            width = length
        if width is None or depth is None:
            long_side = re.search(rf"({_NUM})({_UNIT})长", text, re.I)
            short_side = re.search(rf"({_NUM})({_UNIT})(?:宽|开间|面宽)", text, re.I)
            w = long_side or short_side
            d = re.search(rf"({_NUM})({_UNIT})(?:深|进深)", text, re.I) or (short_side if long_side else None)
            if (w and d) or (width is None and depth is None):
                width = _mm(*w.groups()) if w else None
                depth = _mm(*d.groups()) if d else None
    return width, depth, float(area[1]) if area else None


def _create(text: str, width: int | None, depth: int | None, area: float | None) -> dict:
    text = re.sub(_AREA, "", text, flags=re.I)
    bedrooms = re.search(_COUNT, text) or re.search(r"卧室(?:数量)?(?:要|共|为|需)?(\d+)个?", text)
    beds = int(bedrooms[1]) if bedrooms else 2
    bathrooms = re.search(_BATH, text) or re.search(r"卫生间(?:数量)?(?:要|共|为|需)?(\d+)个?", text)
    baths = int(bathrooms[1]) if bathrooms else 1
    study = "书房" in text and not re.search(r"(?:不要|不带|不含|不用|不设|无|去掉|取消|没有)(?:单独的?)?书房", text)
    if study and re.search(r"(?:其中|内含|含|包含)(?:的?1间?)?(?:是|为|做|用作|作)?书房", text):
        beds -= 1
    if not 1 <= beds <= 3 or not 1 <= baths <= 2 or re.search(r"[2-9][个间]?书房", text):
        return _decline("单层户型现支持 1–3 间卧室、1–2 个卫生间，另可带一间书房。请调整房间数量。")
    if area is not None:
        if not 36.4 <= area <= 432:
            return _reply("请提供 36.4–432 平方米以内的外轮廓面积，或直接说开间和进深。")
        if width is None and depth is None:
            depth = max(5600, min(18000, round(math.sqrt(area / 1.4) * 10) * 100))
            depth = min(depth, round(area * 1_000_000 / 6500))
        if width is None and depth:
            width = round(area * 1_000_000 / depth)
        elif depth is None and width:
            depth = round(area * 1_000_000 / width)
        elif width and depth and abs(width * depth / 1_000_000 - area) > max(1, area * .02):
            return _decline("面积和开间、进深不一致。请只给一组确定的外轮廓尺寸或总面积。")
    if width is None or depth is None:
        if width is not None:
            return _reply(f"请补充进深，开间已记录为 {width} mm。")
        if depth is not None:
            return _reply(f"请补充开间，进深已记录为 {depth} mm。")
        return _reply("请补充户型的开间和进深，例如「12 米 × 8 米」，也可以给总面积，例如「约 90 平」。")
    if not 6500 <= width <= 24000 or not 5600 <= depth <= 18000:
        return _decline("请将开间设在 6.5–24 米，进深设在 5.6–18 米。")
    return {"op": "create", "width": width, "depth": depth,
            "bedrooms": beds, "bathrooms": baths, "study": study}


def _targets(text: str, plan: dict, selected: str | None, door: bool) -> list[dict]:
    """An explicit reference always wins over the current selection."""
    objects = plan["doors" if door else "rooms"]
    names = {room["id"]: room["name"] for room in plan["rooms"]}
    ids = {f"{prefix}{int(n):02d}" for prefix, n in re.findall(r"([DR])(\d+)", text.upper())}
    if ids:
        return [obj for obj in objects if ids == {obj["id"]} or ids == {obj.get("roomId")}]
    text = text.replace("洗手间", "卫生间").replace("厕所", "卫生间").replace("大门", "入户门")
    if "主卧室" in text or "次卧室" in text:
        text = text.replace("卧室", "卧")
    matches = []
    for obj in objects:
        label = names.get(obj.get("roomId")) or obj["name"]
        aliases = {label, obj["name"], re.sub(r"\d+$", "", label)}
        if label in ("主卧", "卧室"):
            aliases |= {"卧室", "主卧"}
        elif re.fullmatch(r"次卧\d*", label):
            aliases |= {"卧室", "次卧"}
        if any(alias and alias in text for alias in aliases):
            matches.append(obj)
    if matches:
        exact = [o for o in matches if re.search(r"\d+$", names.get(o.get("roomId"), o["name"]))
                 and names.get(o.get("roomId"), o["name"]) in text]
        return exact or matches
    if re.search(r"卧室|主卧|次卧|书房|厨房|卫生间|入户|客厅|阳台|餐厅|儿童房|[室厅卧间房卫]的?门|右边的?|左边的?|那扇|哪扇", text):
        return []
    if selected:
        return [o for o in objects if selected in (o["id"], o.get("roomId"))]
    return []


def _previous(history: list[dict]) -> str:
    """Use earlier turns only for a clear follow-up, never replay an arbitrary edit."""
    return next((h.get("content", "") for h in reversed(history) if h.get("role") == "user"), "")


def _door_edit(text: str, plan: dict, selected: str | None) -> dict:
    protected = set()
    clauses = []
    for clause in re.split(r"[,。;]", text):
        if clause.endswith(("不动", "保持原位")):
            protected.update(d["id"] for d in _targets(clause, plan, None, True))
        else:
            clauses.append(clause)
    doors = _targets(",".join(clauses), plan, selected, True)
    if len(doors) != 1:
        choices = "、".join(f"{d['name']} {d['id']}" for d in doors or plan["doors"])
        return _reply(f"请补充一个明确门号，或在图上选中门。可选 {choices}。")
    door = doors[0]
    target = door["id"]
    if target in protected:
        return _decline(f"您要求 {target} 保持原位，请指定另一个门号。")
    move = re.search(_MOVE, text)
    measure = rf"({_NUM})({_UNIT})"
    distances = re.findall(measure, text, re.I)
    if not move and not distances and re.search(r"多宽|多少|现在|尺寸|多大", text):
        return _reply(f"{door['name']} {target} 门洞宽 {door['width']} mm，左侧墙段 {door['left']} mm，右侧 {door['right']} mm。")
    if not distances:
        what = "移动距离" if move else "目标门洞宽度"
        return _reply(f"请补充 {target} 的{what}和单位，例如「{'300 毫米' if move else '90 厘米'}」。")
    if len(distances) == 2:
        if move:
            fixed = re.search(rf"(?:门洞?宽度?|宽度|门洞)(?:保持|仍为)?{measure}(?:不变)?", text, re.I)
            if fixed and _mm(*fixed.groups()) == door["width"]:
                distances.remove(fixed.groups())
        elif re.search(rf"(?:由|从){measure}(?:改[为成到]|调[到整]|变为)", text, re.I):
            if _mm(*distances[0]) == door["width"]:
                distances.pop(0)
    if len(distances) > 1 or re.search(r"(?:-|负)\d|或者|还是|[~～]", text):
        return _decline("请一次只给出一个明确的正数和单位，移动方向请用左或右说明。")
    amount = _mm(*distances[0])
    if amount == 0:
        return _decline("请输入大于零的毫米数。")
    if move:
        if re.search(r"移到|移至|挪到|挪至|距墙|距[左右]", text):
            return _decline("请用相对位移描述，例如「书房门向右移 300 毫米」。")
        axes = ("左", "右") if door["axis"] == "x" else ("上", "下")
        directions = set(re.findall(r"(?:朝|向|往)([左右上下])|([左右上下])(?=移动?|平移|挪|偏移)", text))
        signs = {a or b for a, b in directions}
        if len(signs) != 1 or not signs.issubset(axes):
            return _reply(f"请补充 {target} 沿墙移动的方向，向{axes[0]}还是向{axes[1]}？")
        delta = amount if axes[1] in signs else -amount
        return {"op": "move_door", "target": target, "delta": delta}
    if not re.search(r"改为|改成|调到|设为|改到|调整为|调整到|加宽到|缩窄到|缩小到|扩大到", text):
        if re.search("加宽|增宽|宽度增加", text):
            amount += door["width"]
        elif re.search("缩窄|改窄|窄一点|宽度减少", text):
            amount = door["width"] - amount
    return {"op": "resize_door", "target": target, "width": amount}


TRACE_HELP = ("还原图支持按门号或选中门移位、调整门宽和查看尺寸，也可以打开标注。"
              "例如「D01 门宽改为 850 毫米」。")
_TRACE_ID = r"[dD]([0-9]+)"
_TRACE_VERB = r"(?:移动?|平移|偏移|挪动?|错开|让出)"
_FURNITURE = {
    "bed": "单人床|双人床|大床|床铺|床", "wardrobe": "衣柜|衣橱",
    "sofa": "沙发", "tv": "电视柜|电视机|电视", "coffee": "茶几|咖啡桌", "rug": "地毯",
    "kitchenette": "厨房柜|厨房台面|橱柜|厨柜|料理台|厨房操作台",
    "sink": "洗菜盆|洗菜池|厨房水槽|水槽|水池", "cooktop": "燃气灶|灶台|灶具|炉灶",
    "dining": "餐桌椅|餐桌|餐台", "vanity": "洗漱台|洗脸盆|洗手台|洗手盆|台盆|浴室柜",
    "toilet": "坐便器|座便器|马桶",
}
_FURNITURE_WORD = re.compile("|".join(f"(?P<{kind}>{words})" for kind, words in _FURNITURE.items()))
_FIT_ID = r"[fF]([0-9]+)"
_ORDINAL = rf"第({_CN}|\d+)[个台张套件把只]?|({_CN}|\d+)号"
_LOCATION = r"(?<![朝往向])最?(左上|右上|左下|右下|[左右上下])(?:角落?|侧|方|边|面)(?:的)?(?:那[张个件台套把])?"


def _at_side(items: list[dict], location: str, plan: dict) -> list[dict]:
    """Intersect the extreme rows/columns. Nearly aligned centers count as a tie."""
    result = items
    for side in location:
        pos, size = ("x", "w") if side in "左右" else ("z", "d")
        centers = {i["id"]: i[pos] + i[size]/2 for i in items}
        edge = (min if side in "左上" else max)(centers.values())
        middle = plan["width" if side in "左右" else "depth"]/2
        if (side in "左上" and edge > middle) or (side in "右下" and edge < middle):
            return []
        result = [i for i in result if abs(centers[i["id"]] - edge) <= i[size]*.25]
    return result


def _furniture_action(task: str, item: dict) -> dict:
    target = item["id"]
    task = re.sub(rf"{_CN}(?=度|°)", _cn_number, task)
    if task in ("", "信息", "尺寸", "位置", "坐标", "朝向") or re.search(
            r"[?吗呢]|多宽|多大|多少|能否|能不能|可不可以|如何|怎么|建议|什么|哪里|在哪", task):
        return _reply(f"{target} {item['name']} 占地 {item['w']} × {item['d']} mm，"
                      f"左上角坐标 ({item['x']}, {item['z']}) mm，旋转角度 {item['turn']*90}°。")
    rotation = re.fullmatch(r"(顺时针|逆时针|向左|向右|往左|往右)?(?:旋转|转动|转)?(90|180|270)(?:度|°)", task)
    if rotation:
        turns = int(rotation[2]) // 90
        if rotation[1] in ("逆时针", "向左", "往左"):
            turns = -turns
        turns = {1: 1, 2: 2, 3: -1}[turns % 4]
    elif re.fullmatch(r"(?:换|改)(?:一个|个|下)?(?:方向|朝向)|顺时针(?:旋转|转动|转)", task):
        turns = 1
    elif re.fullmatch(r"逆时针(?:旋转|转动|转)", task):
        turns = -1
    elif re.fullmatch(r"[调掉]个?头|转过来|转个身|(?:旋转|转动|转)半圈|反过来", task):
        turns = 2
    else:
        turns = None
    if turns:
        return {"op": "rotate_furniture", "target": target, "turns": turns}
    if re.search("转|方向|朝向|度|°", task):
        return _decline("请指定顺时针或逆时针旋转 90°，或调头 180°，一次只调整一件家具。")
    step = rf"(?:{_TRACE_VERB})?(?:向|朝|往)?([左右上下])(?:侧|边|方)?(?:{_TRACE_VERB})?({_NUM})({_UNIT})"
    delta = {}
    for part in re.split(r"(?:[,、]?(?:然后|再|并且|同时|并)|[,、])", task):
        match = re.fullmatch(step, part, re.I)
        if not match or not re.search(r"向|朝|往|" + _TRACE_VERB, part):
            return _reply(f"请补充 {target} 的移动方向、距离和单位，例如「向右移动 20 厘米」。")
        axis = "dx" if match[1] in "左右" else "dz"
        amount = _mm(match[2], match[3])
        if axis in delta or not amount:
            return _decline("每个方向只能给出一个大于零的距离。")
        delta[axis] = amount if match[1] in "右下" else -amount
    return {"op": "move_furniture", "target": target, "dx": delta.get("dx", 0), "dz": delta.get("dz", 0)}


def _furniture_follow_up(text: str, history: list[dict], selected: str | None) -> str:
    if not history or history[-1]["role"] != "assistant":
        return text
    last = history[-1]["content"]
    if last.startswith("请指定一件家具，可选"):
        previous = _normalise(_previous(history))
        if re.fullmatch(_FIT_ID, text) and text.upper() in re.findall(r"F\d+", last):
            return text + previous
        if re.fullmatch(_ORDINAL, text) or re.fullmatch(_LOCATION, text):
            return text + previous
    asked = re.match(r"请补充 (F\d+) 的移动方向", last)
    if asked and selected in (None, asked[1]):
        previous = _normalise(_previous(history))
        if re.fullmatch(_UNIT, text, re.I) and re.search(r"\d$", previous):
            return previous + text
        if re.fullmatch(_NUM + _UNIT, text, re.I) and re.search(r"(?:移|挪)动?(?:一点)?$", previous):
            return previous.removesuffix("一点") + text
    return text


def _furniture_intent(text: str, plan: dict, selected: str | None) -> dict | None:
    """Resolve a single editable furniture reference. Never fall back to an unrelated selection."""
    refs = re.findall(_FIT_ID, text)
    words = list(_FURNITURE_WORD.finditer(text))
    explicit = bool(refs or words or "家具" in text)
    if re.search(_TRACE_ID + "|门", text):
        return _decline("请一次只调整一扇门或一件家具。") if explicit else None
    if not explicit and not (selected and re.fullmatch(_FIT_ID, selected)):
        if plan.get("furniture") and re.search(r"旋转|转动|顺时针|[调掉]个?头|换个方向", text):
            return _reply("请选中一件家具，或提供需要转向的家具编号。")
        return None
    if not explicit and re.search(r"标注|尺寸线|尺寸图层|导出|下载|面积|图幅|总宽|总深|dxf", text, re.I):
        return None
    if re.search(r"不要|别|取消|停止|不动|不改|不用|删除|拆|保持原位|[负+-]\d|\d{9,}", text):
        return _decline("未调整家具。")
    if len(refs) > 1 or len(words) > 1:
        return _decline("请一次只指定一件家具。")
    items = [i for i in plan.get("furniture", []) if i["kind"] != "rug"]
    kind = words[0].lastgroup if words else None
    if kind == "rug":
        return _decline("地毯是装饰，不能单独移动或旋转。")
    task = re.sub(_FIT_ID + "号?", "", text)
    location = re.search(_LOCATION, task)
    ordinal = re.search(_ORDINAL, task)
    if kind:
        items = [i for i in items if i["kind"] == kind]
        if words[0][0] in ("单人床", "双人床"):
            single = words[0][0] == "单人床"
            items = [i for i in items if (min(i["w"], i["d"]) < 1300) == single]
        # Duplicate display names are serialized as "床 1", "床 2", etc.
        serial = re.search(re.escape(words[0][0]) + r"(\d+)(?=$|[的往向朝左上右下移挪旋转调掉换顺逆])", task)
        if serial:
            items = [i for i in items if re.search(r"(?<!\d)" + serial[1] + "$", i["name"])]
            task = task.replace(serial[0], "", 1)
        task = _FURNITURE_WORD.sub("", task)
    if ordinal:
        number = ordinal[1] or ordinal[2]
        index = int(number if number.isdigit() else re.sub(_CN, _cn_number, number))
        items = items[index-1:index] if index else []
        task = task.replace(ordinal[0], "", 1)
    if location and items:
        items = _at_side(items, location[1], plan)
        task = task.replace(location[0], "", 1)
    if refs:
        items = [i for i in items if i["id"] == f"F{int(refs[0]):02d}"]
    elif re.search(r"选中|所选|当前|这[张个件台套把]", text) or not (kind or ordinal or location):
        items = [i for i in items if i["id"] == selected]
    elif len(items) > 1 and not location and any(i["id"] == selected for i in items):
        items = [i for i in items if i["id"] == selected]
    if not items:
        return _decline("找不到对应的可编辑家具，请点选家具或指定有效编号。")
    if len(items) != 1:
        return _reply("请指定一件家具，可选 " + "、".join(i["id"] for i in items) + "。")
    task = re.sub(r"请|麻烦|帮我|给我|把|将|编号为?|家具|当前|已选中|选中|所选|它|这[张个件台套把]|的|一下", "", task)
    return _furniture_action(task.strip("。!,").removesuffix("吧"), items[0])


def _trace_info(door: dict) -> dict:
    negative, positive = "左右" if door["axis"] == "x" else "上下"
    return _reply(f"{door['id']} 门洞宽 {door['width']} mm，最大可调到 {door['maxWidth']} mm。"
                  f"向{negative}可移 {door['left']} mm，向{positive}可移 {door['right']} mm。"
                  f"门洞中心坐标为 ({door['x']}, {door['y']}) mm。")


def _trace_follow_up(text: str, history: list[dict], selected: str | None) -> str:
    """Resume only an explicit clarification, never a completed edit or a new selection."""
    if not history or history[-1]["role"] != "assistant":
        return text
    last = history[-1]["content"]
    previous = _normalise(_previous(history)).rstrip("。!?,")
    if last.startswith("请补充一个门号") and re.fullmatch(_TRACE_ID, text):
        return text + "," + previous
    asked = re.match(r"请补充 (D\d+) 的", last)
    if not asked or (not re.search(_TRACE_ID, previous) and asked[1] != selected):
        return text
    if "方向" in last and re.fullmatch(r"[向往]?[左右上下]", text):
        return previous + "向" + text[-1]
    if "单位" in last:
        if re.fullmatch(_UNIT, text, re.I):
            return previous + text
        if re.fullmatch(_NUM + _UNIT, text, re.I):
            previous = previous.removesuffix("一点")
            if not re.search(_TRACE_ID + "$", previous):
                previous = re.sub(_NUM + "$", "", previous)
            return previous + "," + text
    return text


def _trace_intent(text: str, plan: dict, selected: str | None, history: list[dict]) -> dict:
    """Accept only one measured edit on an identified opening in a calibrated trace."""
    furniture = _furniture_intent(_furniture_follow_up(text, history, selected), plan, selected)
    if furniture:
        return furniture
    doors = {d["id"]: d for d in plan["doors"]}
    text = _trace_follow_up(text, history, selected)
    question = bool(re.search(r"[?吗呢]|多宽|多大|多远|多少|能否|能不能|可不可以|如何|怎么|建议|什么", text))
    text = text.strip("。!?,")
    if re.search(r"\d{9,}|[负+-]\d", text):
        return _reply("请用正数和明确的单位描述尺寸。")
    if re.search(r"新建|重画|创建|生成|绘制|画一|改名|更名|命名|改叫|[rR]\d|"
                 r"卧室|主卧|次卧|书房|卫生间|厕所|洗手间|厨房|客厅|入户门|大门|阳台|[室厅卧间房卫]的?门", text):
        return _decline("还原图没有房间名称。请按门号或选中门操作，创建新户型请另开项目。")
    if re.search(r"不要|别移|别改|取消|不改|不动|不用|停止|隐藏|拆|删除|打通|承重|保持原位", text):
        return _decline("请指定需要调整的门号或选中的门。")
    ids = {f"D{int(n):02d}" for n in re.findall(_TRACE_ID, text)}
    if len(ids) > 1 or not ids.issubset(doors):
        return _decline("请一次指定图中存在的一个门号。")
    door = doors.get(next(iter(ids), selected))
    # Remove only explicit subjects and politeness markers. Unknown objects or extra
    # actions must not silently fall through to the current selection.
    task = re.sub(_TRACE_ID, "", text)
    if not question and len(re.findall(_NUM, task)) > 1:
        return _decline("请一次只给一个明确的移动距离或目标门宽。")
    task = re.sub(r"请|麻烦|帮我|给我|把|将|当前|已选中|选中|所选|这扇|这个|这道|平开门|门洞|门扇|门|"
                  r"的|一下|一点$|继续|再|[,:。!]", "", task)
    if not question and re.fullmatch(r"(?:给|为)?(?:自动|打开|显示|补全|更新|添加|开启|恢复|全部|所有)*"
                                     r"(?:尺寸标注|标注(?:全部|所有)?(?:净?宽度?|尺寸)?|标出尺寸|尺寸线|尺寸图层)", task):
        return {"op": "annotate"}
    if re.search(r"导出|下载|dxf", text, re.I):
        return _reply("请用工作台的导出菜单下载可编辑的 DXF 图纸。")
    if re.search(r"面积|多少平|图幅|总宽|总深", text):
        return _reply(f"还原图范围为 {plan['width']} × {plan['depth']} mm，无法据此确定房间面积。")
    if re.search(r"几扇门|多少扇门|哪些门|门号有哪些|门的数量", text):
        return _reply(f"还原图中共有 {len(doors)} 扇门。" + "、".join(doors))
    if not ids and re.search(r"如何|怎样|怎么|能做什么|支持什么|帮助", text):
        return _reply(TRACE_HELP)
    if not doors:
        return _reply("还原图中没有可编辑的门。")
    if not door:
        return _reply("请补充一个门号，或在图上选中门。可选 " + "、".join(doors) + "。")
    target = door["id"]
    axes = "左右" if door["axis"] == "x" else "上下"
    if question or task in ("", "信息", "参数", "宽", "宽度", "尺寸", "位置", "坐标", "最大宽度", "可移动范围"):
        return _trace_info(door)

    measurement = re.search(rf"({_NUM})({_UNIT})?", task, re.I)
    action = task[:measurement.start()] + task[measurement.end():] if measurement else task
    action = re.sub(r"宽度?(?:保持不变|不变|别变)$", "", action)
    move = re.fullmatch(rf"(?:朝|向|往)([左右上下])(?:边|侧|方)?{_TRACE_VERB}?|"
                        rf"{_TRACE_VERB}(?:朝|向|往)([左右上下])|([左右上下]){_TRACE_VERB}", action)
    resize = re.fullmatch(r"(?:净?宽度?(?:调整|修改|设置|调|改|设|变)?|(?:调整|修改|设置|改|调|设)净?宽度?)"
                          r"(?:为|成|到|至)?|(?:加宽|增宽|缩窄|改窄)(?:到|至)", action)
    wider = re.fullmatch(r"加宽|增宽|宽度?增加", action)
    narrower = re.fullmatch(r"缩窄|改窄|宽度?减少", action)
    if re.fullmatch(_TRACE_VERB, action):
        return _reply(f"请补充 {target} 的移动方向，向{axes[0]}还是向{axes[1]}？")
    if not (move or resize or wider or narrower):
        return _reply(TRACE_HELP)
    if move:
        direction = move[1] or move[2] or move[3]
        if direction not in axes:
            return _decline(f"{target} 只能沿墙向{axes[0]}或向{axes[1]}移动。")
    if not measurement or not measurement[2]:
        what = "移动距离" if move else "宽度调整值"
        return _reply(f"请补充 {target} 的{what}和单位，例如「{'10 厘米' if move else '850 毫米'}」。")
    amount = _mm(*measurement.groups())
    if amount <= 0:
        return _decline("请输入大于零的毫米数。")
    if move:
        return {"op": "move_door", "target": target, "delta": amount if direction == axes[1] else -amount}
    width = door["width"] + amount if wider else door["width"] - amount if narrower else amount
    return {"op": "resize_door", "target": target, "width": width}


def parse_local(message: str, plan: dict | None, selected: str | None = None,
                history: list[dict] | None = None) -> dict:
    """Return one proposed operation; all geometric checks still run in the engine."""
    text = _normalise(message)
    if plan and plan.get("kind") == "trace":
        return _trace_intent(text, plan, selected, history or [])
    if plan:
        for room in plan["rooms"]:
            text = text.replace(room["name"]+"入口", room["name"]+"门")
    history = history or []
    last = history[-1].get("content", "") if history and history[-1].get("role") == "assistant" else ""
    if text in ("取消", "算了", "不改了", "停止", "不用了"):
        return _reply("已停止，不修改图纸。")
    if re.search(r"拆|打通|承重|打掉|砸墙|取消标注|隐藏标注|删除|不要改|别改动|"
                 r"(?:别|不要|不)(?:向[左右])?(?:平?移|挪|改名|标注)", text):
        return _decline("局部修改支持移动门、调整门宽、修改房间名和添加标注。")
    if re.search(r"\d{9,}", text):
        return _reply("数值过大，请检查单位和尺寸。")
    if last.startswith("请补充") and not re.search(_NEW, text) and not (
        re.search(r"门|[dD]\d+", text) and re.search(_MOVE + "|" + _WIDTH, text)
    ):
        cursor = len(history) - 1
        fragments = []
        while cursor > 0 and history[cursor].get("content", "").startswith("请补充"):
            if history[cursor - 1].get("role") != "user":
                break
            fragments.append(_normalise(history[cursor - 1].get("content", "")))
            cursor -= 2
        if fragments:
            previous = ",".join(reversed(fragments))
            if re.search(r"方向", last) and re.fullmatch(r"[左右上下]", text):
                text = "向" + text
            if last.startswith(("请补充进深", "请补充开间")) and re.fullmatch(_NUM + _UNIT, text, re.I):
                text = last[3:5] + text
            if re.fullmatch(_UNIT, text, re.I) and re.search(r"\d$", previous):
                text = previous + text
            else:
                text = previous + "," + text
    text = text.strip("。!?！？,，")
    if re.search(r"\d{9,}|[负-]\d", text):
        return _reply("请用正数和明确的单位描述尺寸。")
    if (plan and re.search(r"面积|多大|多少平", text)
            and not re.search("|".join((_AREA, _ANNOTATE, _MOVE, _NEW)), text, re.I)):
        rooms = _targets(text, plan, None, False)
        if re.search(r"所有|各个|各房|每个|分别",text) and not rooms:
            rooms = plan["rooms"]
        if rooms:
            return _reply("、".join(f"{r['name']} {r['area']:.2f} 平方米" for r in rooms) + "。")
        return _reply(f"外轮廓 {plan['width']} × {plan['depth']} mm，"
                      f"面积约 {plan['width'] * plan['depth'] / 1_000_000:.2f} 平方米。")
    width, depth, area = _dimensions(text)
    is_door = bool(re.search(r"门|[dD]\d+", text))
    moving = bool(re.search(_MOVE, text))
    if moving and re.search("窗|家具|桌|床|沙发|空调|插座|柜|阳台|墙体", text):
        return _decline("目前只支持沿原墙平移门洞。请指定房间的门或门号、方向、距离和单位。")
    if moving and re.search(_RENAME + "|改宽|加宽|缩窄", text):
        return _decline("请将移门、修改门宽和改名分开提出。")
    if (plan and re.search(_ANNOTATE, text) and not moving and not is_door and
            not any((width, depth, area)) and not re.search(_COUNT, text)):
        return {"op": "annotate"}
    if plan and re.search("同样尺寸|沿用尺寸|尺寸不变|一样的尺寸", text) and re.search(_NEW, text):
        width, depth = plan["width"], plan["depth"]
    chosen_width = selected and re.search(_WIDTH, text) and depth is None and area is None
    renaming = re.search(_RENAME, text)
    if plan and renaming and re.search(_COUNT + "|" + _BATH, text[renaming.end():]):
        return _decline("调整户型分间需要重新排布，请用「按同样尺寸新建三室一厅」指定新户型。")
    if not moving and (re.search(_NEW, text) or not (is_door or chosen_width or renaming)) and (
        re.search(_COUNT + "|" + _BATH + "|户型|平面图|住宅|公寓", text) or
        width is not None or depth is not None or area is not None
    ):
        if re.search(r"卧室|卫生间|厨房|书房|客厅", text) and not re.search(
            _NEW + "|" + _COUNT + "|户型|平面图|住宅|公寓|总面积", text
        ):
            return _decline("当前支持调整门和房间名称。要新建整套户型，请说明总开间、进深或总面积。")
        return _create(text, width, depth, area)
    if not plan:
        return _reply("先画一套户型吧。请说开间、进深或总面积，例如「画一套 12 米 × 8 米的两室一厅，带书房」。")
    if not selected and re.search(r"再|继续|还是|它|同一扇|这扇", text):
        prior = _targets(_normalise(_previous(history)), plan, None, True)
        if len(prior) == 1:
            selected = prior[0]["id"]
    door_query = is_door and re.search(r"多宽|多少|尺寸|多大", text) and not re.search(_ANNOTATE, text)
    if moving or door_query or (is_door or selected) and (
        re.search(_WIDTH, text) or re.search(rf"(?:改为|改成|调到|改到|设为|宽){_NUM}", text)
    ):
        if not is_door and not selected:
            return _reply("请补充要调整的门号或房间，例如「书房门向右移 300 毫米」。")
        return _door_edit(text, plan, selected)
    if renaming:
        source = text[:renaming.start()]
        name = text[renaming.end():].strip("‘’“”「」『』\u0022'为成:。")
        rooms = _targets(source, plan, selected, False)
        if len(rooms) != 1:
            return _reply("请指定一个房间或房间编号，例如「把书房改名为客房」。")
        if not re.fullmatch(r"[\u4e00-\u9fffA-Za-z0-9]{1,8}", name):
            return _reply("请提供 1–8 个字的房间名，只使用汉字、数字或字母。")
        return {"op": "rename_room", "target": rooms[0]["id"], "name": name}
    if re.search(_ANNOTATE, text):
        return {"op": "annotate"}
    if re.search("导出|下载|dxf", text, re.I):
        return _reply("请用工作台的导出菜单下载可编辑的 DXF 图纸。")
    return _reply("本地指令支持画户型、移门、改门洞宽度、重命名房间和标注。例如「卧室门向右移 20 厘米」。")
