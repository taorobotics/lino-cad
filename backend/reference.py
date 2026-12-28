"""Read measurements and explicit room names from a bounded text DXF.

Only read model-space tags. Do not instantiate blocks, follow references, load
embedded objects or evaluate any fields in an uploaded drawing.
"""
from collections import Counter
from io import StringIO
from math import isfinite
import re
import unicodedata

from ezdxf.lldxf.const import DXFError
from ezdxf.lldxf.encoding import decode_dxf_unicode
from ezdxf.lldxf.tagger import ascii_tags_loader
from ezdxf.lldxf.tags import group_tags
from ezdxf.lldxf.validator import dxf_info
from ezdxf.tools.text import fast_plain_mtext

MAX_BYTES = 4 * 1024 * 1024
_UNITS = {1: ("in", 25.4), 2: ("ft", 304.8), 4: ("mm", 1), 5: ("cm", 10),
          6: ("m", 1000), 14: ("dm", 100)}
_WALL = re.compile(r"墙|(?:^|[-_ .])walls?(?:$|[-_ .])", re.I)
_NON_WALL = re.compile(r"标注|尺寸|文字|图框|填充|轴线|dim|text|anno|hatch|grid", re.I)
_ROOM = re.compile(
    r"(?:(?P<bed>主卧室?|次卧室?|卧室|客卧|客房|儿童房|老人房|(?:master|guest)?bedroom)"
    r"|(?P<bath>卫生间|主卫|次卫|客卫|公卫|洗手间|卫浴间?|浴室|厕所|bathroom|bath|wc|toilet)"
    r"|(?P<study>书房|书室|工作室|study|homeoffice)"
    r"|(?P<other>客厅|餐厅|客餐厅|厨房|过厅|过道|门厅|走廊|阳台|玄关|衣帽间|储物间|楼梯间"
    r"|kitchen|balcony|livingroom|diningroom|hallway|hall))"
    r"(?:[-_]?[\d一二三四五六七八九]{1,2})?", re.I,
)


def _read_text(data):
    data = data.removeprefix(b"\xef\xbb\xbf").replace(b"\r\n", b"\n").replace(b"\r", b"\n")
    if data.count(b"\n") > 500_000 or any(len(line) > 8192 for line in data.split(b"\n")):
        raise ValueError("DXF 内容过于复杂，请导出简化的单层平面图。")
    if not data.rstrip().endswith(b"\nEOF"):
        raise ValueError("DXF 文件不完整，缺少结束标记。")
    try:
        info = dxf_info(StringIO(data.decode("latin1")))
    except (TypeError, AttributeError) as exc:
        raise ValueError("DXF 文件头无效。") from exc
    encoding = "utf-8" if info.version >= "AC1021" else info.encoding
    return data.decode(encoding), _UNITS.get(info.insert_units, ("unknown", None))


def _modelspace(text):
    """Stream entity records, ignoring paperspace and all block definitions."""
    section = None
    seen = False
    for group in group_tags(ascii_tags_loader(StringIO(text))):
        kind = group[0].value
        if kind == "SECTION":
            if section is not None or len(group) < 2 or group[1].code != 2:
                raise ValueError()
            section = group[1].value
            if section == "ENTITIES":
                if seen:
                    raise ValueError()
                seen = True
        elif kind == "ENDSEC":
            if section is None:
                raise ValueError()
            section = None
        elif kind == "EOF":
            if not seen or section is not None:
                raise ValueError()
            return
        elif section is None:
            raise ValueError()
        elif section == "ENTITIES":
            if int(group.get_first_value(67, "0")) == 0 and group.get_first_value(410, "Model").lower() == "model":
                yield kind, group
    raise ValueError()


def _number(value):
    n = float(value)
    if not isfinite(n) or abs(n) > 1e12:
        raise ValueError()
    return n


def _wall_points(kind, group):
    if kind == "LINE":
        for code in (10, 11):
            yield _number(group.get_first_value(code)), _number(group.get_first_value(code + 10))
    elif kind in ("VERTEX", "LWPOLYLINE"):
        xs = group.find_all(10)
        ys = group.find_all(20)
        for x, y in zip(xs, ys, strict=True):
            yield _number(x.value), _number(y.value)


def _dimension(group, spans):
    """Use dimension extension point coordinates, not display text or scale."""
    mode = int(group.get_first_value(70, "0")) & 15
    if mode not in (0, 1):  # Only linear and aligned dimensions.
        return
    points = [group.get_first_value(code, None) for code in (13, 23, 14, 24)]
    if any(p is None for p in points):
        return
    x1, y1, x2, y2 = map(_number, points)
    if mode == 1:
        if x1 != x2 and y1 != y2:
            return
        axis = int(x1 == x2)
    else:
        angle = _number(group.get_first_value(50, "0")) % 180
        if min(angle, 180 - angle, abs(angle - 90)) > .01:
            return
        axis = int(45 < angle < 135)
    a, b = (x1, x2) if axis == 0 else (y1, y2)
    if a != b:
        spans[axis].append((min(a, b), max(a, b)))


def _span(points, spans, factor, name, warnings):
    """Join adjacent intervals and collapse duplicate or nested dimensions."""
    wall = (min(points), max(points)) if points and max(points) > min(points) else None
    runs = []
    eps = 1 / factor  # tolerance in drawing units, equivalent to one millimetre
    for start, end in sorted(spans):
        if runs and start <= runs[-1][1] + eps:
            runs[-1][1] = max(runs[-1][1], end)
        else:
            runs.append([start, end])
    if wall:
        lo, hi = wall
        if len(runs) == 1 and abs(runs[0][0] - lo) <= eps and abs(runs[0][1] - hi) <= eps:
            source = "的墙体外包与尺寸链一致"
        elif runs and (runs[0][0] < lo - eps or runs[-1][1] > hi + eps):
            warnings.append(f"{name}的尺寸链超出墙体范围，需手动确认。")
            return None, "证据冲突"
        else:
            source = "依据墙体外包"
            warnings.append(f"{name}仅依据墙体外包，缺少完整尺寸链复核。")
    elif len(runs) == 1:
        lo, hi = runs[0]
        source = "依据尺寸链"
        warnings.append(f"{name}仅依据尺寸链，请确认标注覆盖整个户型。")
    else:
        warnings.append(f"未找到可确认{name}的墙体或连续尺寸链。")
        return None, "证据不足"
    mm = round((hi - lo) * factor)
    if mm <= 0:
        return None, "尺寸过小"
    return mm, source


def _room_label(kind, group):
    raw = "".join(t.value for t in group if t.code in (1, 3))
    if not raw or len(raw) > 256:
        return None
    label = decode_dxf_unicode(raw)
    if kind == "MTEXT":
        label = fast_plain_mtext(label).split("\n", 1)[0]
    label = re.sub(r"\s+", "", unicodedata.normalize("NFKC", label))
    match = _ROOM.fullmatch(label)
    if not match:
        return None
    x, y = (_number(group.get_first_value(c)) for c in (10, 20))
    return match.lastgroup, label, x, y


def _collect(text, units, factor):
    points = ([], [])
    spans = ([], [])
    names = {}
    count = dimensions = 0
    polyline_wall = False
    for kind, group in _modelspace(text):
        if kind not in ("VERTEX", "SEQEND", "ATTRIB"):
            count += 1
        if count > 40_000:
            raise ValueError()
        layer = decode_dxf_unicode(group.get_first_value(8, "0"))
        wall = bool(_WALL.search(layer) and not _NON_WALL.search(layer))
        if kind == "POLYLINE":
            polyline_wall = wall
        elif kind == "SEQEND":
            polyline_wall = False
        elif kind == "DIMENSION":
            dimensions += 1
            _dimension(group, spans)
        elif kind in ("TEXT", "MTEXT"):
            room = _room_label(kind, group)
            if room:
                category, label, x, y = room
                names[(label.lower(), x, y)] = (category, label)
        elif wall or (kind == "VERTEX" and polyline_wall):
            for x, y in _wall_points(kind, group):
                points[0].append(x)
                points[1].append(y)
    if not count:
        raise ValueError()

    warnings = []
    if factor is None:
        width = depth = None
        basis = "图纸单位未知"
        warnings.append("未声明可换算的绘图单位，请手动填写毫米尺寸。")
    else:
        width, x_source = _span(points[0], spans[0], factor, "总宽", warnings)
        depth, y_source = _span(points[1], spans[1], factor, "进深", warnings)
        basis = f"总宽和进深{x_source}" if x_source == y_source else f"总宽{x_source}，进深{y_source}"
    labels = [label for _, label in names.values()]
    counts = Counter(category for category, _ in names.values())
    if "阳台" in labels or "balcony" in (s.lower() for s in labels):
        warnings.append("参考图含阳台，外包尺寸可能包含外挑部分，请核对主体尺寸。")
    missing = [name for cat, name in (("bed", "卧室"), ("bath", "卫生间"), ("study", "书房")) if not counts[cat]]
    if missing:
        warnings.append("未识别到" + "、".join(missing) + "标签，请手动确认。")
    if counts["bed"] > 3 or counts["bath"] > 2 or counts["study"] > 1:
        warnings.append("房间数超出当前模板范围，请先核对是否包含多个户型或楼层。")
    if len(labels) > 32:
        warnings.append("房名仅展示前 32 项，请确认是否为单层户型。")
    return dict(width=width, depth=depth, bedrooms=counts["bed"] or None,
                bathrooms=counts["bath"] or None, study=True if counts["study"] else None,
                labels=labels[:32], units=units, dimensions=dimensions, entities=count,
                warnings=warnings, basis=basis + "。房间以模型空间文字为准，不展开图块。")


def analyze_dxf(data: bytes) -> dict:
    """Suggest template inputs in millimetres. The drawing itself is not imported."""
    if not isinstance(data, bytes) or not data or len(data) > MAX_BYTES:
        raise ValueError("请上传大小不超过 4 MiB 的文本 DXF。")
    if b"\0" in data:
        raise ValueError("请上传文本格式 DXF 文件，不支持 DWG 或二进制 DXF。")
    try:
        text, (units, factor) = _read_text(data)
        return _collect(text, units, factor)
    except (DXFError, ValueError, StopIteration, OverflowError, IndexError) as exc:
        raise ValueError("无法解析参考图，请上传完整的文本 DXF，且模型空间含有效图元。") from exc
