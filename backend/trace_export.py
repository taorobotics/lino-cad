"""Export validated pixel-space traces as editable, layered DXF geometry."""
from io import StringIO



_LAYERS = {
    "wall": ("A-WALL", 7, 35),
    "door": ("A-DOOR", 30, 18),
    "window": ("A-WINDOW", 4, 18),
    "detail": ("A-DETAIL", 8, 13),
}
_FILL = "A-WALL-FILL"
_FIELDS = {"width", "height", "mmPerPixel", "paths", "doors"}
_DOOR = {"x", "y", "r", "sx", "sy", "axis", "score"}
_ARC_START = {(1, -1): 0, (-1, -1): 90, (-1, 1): 180, (1, 1): 270}
MAX_VERTICES = 30_000
MAX_RINGS = 3_000


def _number(value):
    return type(value) in (int, float)


def _check_door(d, w, h):
    if type(d) is not dict or d.keys() != _DOOR:
        raise ValueError("门扇字段不完整或包含未知字段。")
    x, y, r = d["x"], d["y"], d["r"]
    sx, sy = d["sx"], d["sy"]
    if (type(sx) is not int or type(sy) is not int or (sx, sy) not in _ARC_START
            or d["axis"] not in ("x", "y")):
        raise ValueError("门扇开启方向无效。")
    if not _number(d["score"]) or not 0 <= d["score"] <= 1:
        raise ValueError("门扇识别分数无效。")
    if (not all(_number(v) for v in (x, y, r))
            or not (0 <= x < w and 0 <= y < h and 0 < r < min(w, h))
            or not (0 <= x + sx * r < w and 0 <= y + sy * r < h)):
        raise ValueError("门扇铰点、半径或开启范围超出图面。")


def _ring(flat, w, h):
    if any(type(v) is not int or not 0 <= v < (h if i % 2 else w)
           for i, v in enumerate(flat)):
        raise ValueError("轮廓坐标必须是图面内的整数像素。")
    points = []
    for point in zip(flat[::2], flat[1::2]):
        if not points or point != points[-1]:
            points.append(point)
    if points[-1] == points[0]:
        points.pop()
    if len(points) < 3 or not sum(
        x * points[i - 1][1] - y * points[i - 1][0] for i, (x, y) in enumerate(points)
    ):
        raise ValueError("闭合轮廓至少需要三个顶点且面积不能为零。")
    return points


def _validate(drawing):
    if type(drawing) is not dict or drawing.keys() != _FIELDS:
        raise ValueError("图纸字段不完整或包含未知字段。")
    w, h, mm = drawing["width"], drawing["height"], drawing["mmPerPixel"]
    if any(type(v) is not int or not 1 <= v <= 1400 for v in (w, h)):
        raise ValueError("图面宽高应为 1 至 1400 的整数。")
    if not _number(mm) or not 0 <= mm <= 10000:
        raise ValueError("标定比例应为每像素 0 至 10000 毫米。")
    doors, paths = drawing["doors"], drawing["paths"]
    if type(doors) is not list or len(doors) > 64:
        raise ValueError("门扇格式无效或超过 64 扇。")
    for door in doors:
        _check_door(door, w, h)
    if type(paths) is not dict or paths.keys() != _LAYERS.keys():
        raise ValueError("图层不完整或包含未知图层。")

    rings = vertices = 0
    polygons = []
    for layer in _LAYERS:
        if type(paths[layer]) is not list:
            raise ValueError("图层轮廓格式无效。")
        for polygon in paths[layer]:
            if type(polygon) is not list or not polygon:
                raise ValueError("多边形缺少外轮廓。")
            rings += len(polygon)
            if rings > MAX_RINGS:
                raise ValueError("轮廓超过 3000 个，请缩小识别范围。")
            boundaries = []
            for flat in polygon:
                if type(flat) is not list or len(flat) < 6 or len(flat) % 2:
                    raise ValueError("轮廓需要至少三对坐标。")
                vertices += len(flat) // 2
                if vertices > MAX_VERTICES:
                    raise ValueError("轮廓顶点超过 30000 个，请缩小识别范围。")
                points = _ring(flat, w, h)
                if not boundaries:
                    xs, ys = zip(*points)
                    left, top, right, bottom = min(xs), min(ys), max(xs), max(ys)
                elif any(not (left <= x <= right and top <= y <= bottom) for x, y in points):
                    raise ValueError("孔洞超出外轮廓范围。")
                boundaries.append(points)
            polygons.append((layer, boundaries))
    if not polygons and not doors:
        raise ValueError("图面没有可导出的轮廓或门扇。")
    return polygons


def export_dxf(drawing: dict) -> bytes:
    """Uncalibrated drawings stay unitless. Calibrated drawings use millimetres."""
    return write_geometry(drawing, _validate(drawing))


def write_geometry(drawing, polygons, *, annotate=False):
    """Write only already-validated traces and server-generated revisions."""
    import ezdxf
    from ezdxf.lldxf import const

    scale = drawing["mmPerPixel"] or 1
    w, h = drawing["width"], drawing["height"]
    units = ezdxf.units.MM if drawing["mmPerPixel"] else 0
    doc = ezdxf.new("R2010", units=units)
    for name, color, weight in _LAYERS.values():
        doc.layers.add(name, color=color, lineweight=weight)
    doc.layers.add(_FILL, color=8)
    model = doc.modelspace()

    def xy(x, y):
        return x * scale, (h - y) * scale

    for layer, boundaries in polygons:
        hatch = None
        if layer == "wall":
            hatch = model.add_hatch(dxfattribs={"layer": _FILL})
            hatch.set_solid_fill(color=const.BYLAYER, style=const.HATCH_STYLE_NORMAL)
        for index, ring in enumerate(boundaries):
            points = [xy(x, y) for x, y in ring]
            outline = model.add_lwpolyline(points, close=True, dxfattribs={"layer": _LAYERS[layer][0]})
            if hatch is not None:
                flags = const.BOUNDARY_PATH_DEFAULT if index else const.BOUNDARY_PATH_EXTERNAL
                path = hatch.paths.add_polyline_path(points, is_closed=True, flags=flags)
                hatch.associate(path, [outline])

    attrs = {"layer": _LAYERS["door"][0]}
    if annotate:
        doc.layers.add("A-DIM", color=3)
    for i,d in enumerate(drawing["doors"],1):
        x, y, r = d["x"], d["y"], d["r"]
        sx, sy = d["sx"], d["sy"]
        tip = (x, y + sy * r) if d["axis"] == "x" else (x + sx * r, y)
        model.add_line(xy(x, y), xy(*tip), dxfattribs=attrs)
        start = _ARC_START[sx, sy]
        model.add_arc(xy(x, y), r * scale, start, start + 90, dxfattribs=attrs)
        if annotate:
            vertical = d["axis"] == "y"
            end = (x,y+sy*r) if vertical else (x+sx*r,y)
            base = (x-sx*165/scale,y) if vertical else (x,y-sy*165/scale)
            p1,p2 = sorted((xy(x,y),xy(*end)))
            dimension = model.add_linear_dim(
                base=xy(*base), p1=p1, p2=p2, angle=90 if vertical else 0,
                text=f"D{i:02d}  <>", dimstyle="Standard", dxfattribs={"layer":"A-DIM"},
                override={"dimtxt":85, "dimasz":47, "dimdec":0, "dimexo":20, "dimexe":24,
                          "dimgap":24, "dimscale":1, "dimlfac":1, "dimtix":1})
            dimension.render()

    doc.set_modelspace_vport(max(w, h) * scale * 1.05, (w * scale / 2, h * scale / 2))
    stream = StringIO()
    doc.write(stream)
    return stream.getvalue().encode("utf-8")
