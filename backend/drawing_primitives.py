"""SVG, the 3D scene and editable DXF share one set of drawing geometry."""
from __future__ import annotations

from dataclasses import dataclass
from html import escape
from io import StringIO
from math import isclose

EXTERIOR, PARTITION = 200, 120

# Layer name, ACI, lineweight (hundredths of a millimetre), screen colour, pen.
LAYERS = {
    "wall": ("A-WALL", 7, 50, "#243f4d", 6),
    "door": ("A-DOOR", 7, 25, "#345966", 17),
    "window": ("A-WINDOW", 4, 20, "#476578", 15),
    "text": ("A-TEXT", 7, 20, "#213f4b", 0),
    "dim": ("A-DIMS", 8, 15, "#536e7a", 11),
    "furniture": ("A-FURN", 8, 13, "#8196a1", 12),
}


@dataclass(frozen=True)
class Mark:
    kind: str
    layer: str
    values: tuple
    target: str = ""


def _glazed(x, y, span, vertical=False):
    """A window centred on a clear facade segment with solid returns."""
    gap = round(span * .6 / 100) * 100
    margin = (span - gap) // 2
    stop = margin + gap

    def box(u, length):
        if vertical:
            return x, y + u, EXTERIOR, length
        return x + u, y, length, EXTERIOR

    def point(u, v):
        return (x + v, y + u) if vertical else (x + u, y + v)

    yield Mark("rect", "wall", box(0, margin))
    yield Mark("rect", "wall", box(stop, span - stop))
    yield Mark("rect", "window", box(margin, gap))
    for v in (76, 124):
        yield Mark("line", "window", (*point(margin, v), *point(stop, v)))
    for u in (margin + round(gap / 3), stop - round(gap / 3)):
        yield Mark("line", "window", (*point(u, 0), *point(u, EXTERIOR)))
    # Each north/south facade has its own window locating chain. The two
    # matching side windows only need one common dimension.
    if vertical:
        if x == 0:
            yield Mark("dim", "dim", (0, y + stop, 0, y + margin, -390))
    else:
        outside = y + EXTERIOR if y else 0
        z = outside + 470 if y else -390
        for start, end in ((0, margin), (margin, stop), (stop, span)):
            yield Mark("dim", "dim", (x + start, outside, x + end, outside, z))


def _door(door, band):
    """Sill, hinge, leaf, swing and chain use the same four X coordinates."""
    name, span = door["id"], door["width"]
    centre = door["y"]
    l = int(door["x"] - span / 2)
    r = l + span
    a, b = l - door["left"], r + door["right"]
    sign = 1 if band == "south" else -1
    thickness = EXTERIOR if band == "living" else PARTITION
    top = centre - thickness // 2
    hinge = centre + sign * thickness // 2
    yield Mark("rect", "wall", (a, top, l - a, thickness), name)
    yield Mark("rect", "wall", (r, top, b - r, thickness), name)
    yield Mark("rect", "door", (l, min(hinge, hinge + sign * span), 38, span), name)
    yield Mark("arc", "door", (l, hinge, span, sign), name)
    yield Mark("text", "door", (l + span * .39, hinge + sign * span * .34,
                                name, min(166, span * .22)), name)
    origin = centre - sign * thickness // 2
    z = origin - sign * (470 if band == "living" else 305)
    for x1, x2 in ((a, l), (l, r), (r, b)):
        yield Mark("dim", "dim", (x1, origin, x2, origin, z), name)


@dataclass(frozen=True)
class _Placement:
    fx: float
    fy: float
    scale: float
    table: float
    label_y: float
    label_w: float


def _placement(room, reserve):
    """Fit symbols in a furniture strip, separate from door swings and labels."""
    kind, band = room["kind"], room["band"]
    x, y = room["x"], room["y"]
    w, h = room["w"], room["h"]
    top = y - h / 2
    # In compact rooms these are schematic furniture symbols, not furniture
    # recommendations. Keep their footprints inside the usable rectangle.
    label_w = min(2000, w - 120)
    if kind == "living":
        label_y = top + (h - reserve + 620) / 2
        scale = min((h - reserve - 650) / 2050, (w - min(1450, w * .37)) / 6300, 1.2)
        label_w = min(2350, w - scale * 6300 - 100)
        fx, fy = x - scale * 3150 - label_w / 2, label_y - scale * 1025
        table = 3150 + label_w / scale
    else:
        scale = min((h - reserve - 665) / 1700, (w - 100) / 2850, 1.23)
        if kind in {"kitchen", "bathroom"}:
            scale = min((h - reserve - 665) / 1590, (w - 100) / 1440, 1.1)
        if band == "south":
            label_y = top + reserve + 277
            fy = top + h - 70 - (1590 if kind in {"kitchen", "bathroom"} else 1700) * scale
        else:
            label_y = top + h - reserve - 277
            fy = top + 70
        fx = x - scale * (720 if kind in {"kitchen", "bathroom"} else 1425)
        table = 0
    return _Placement(fx, fy, scale, table, label_y, label_w)


def _place(room, placement: _Placement):
    kind, x = room["kind"], room["x"]
    fx, fy, scale = placement.fx, placement.fy, placement.scale
    label_y, label_w = placement.label_y, placement.label_w

    def rect(u, v, dw, dh):
        return Mark("rect", "furniture", (fx + u * scale, fy + v * scale, dw * scale, dh * scale))

    def line(u, v, u2, v2):
        return Mark("line", "furniture",
                    (fx + u * scale, fy + v * scale, fx + u2 * scale, fy + v2 * scale))

    def circle(u, v, radius):
        return Mark("circle", "furniture", (fx + u * scale, fy + v * scale, radius * scale))

    if kind == "living":
        yield rect(0, 275, 310, 1500)
        yield rect(105, 500, 80, 1050)
        yield rect(830, 125, 2160, 1800)
        yield rect(2170, 0, 825, 2050)
        for v in (145, 735, 1325):
            yield rect(2215, v, 570, 570)
        yield rect(2840, 145, 115, 1750)
        yield rect(1140, 485, 595, 1090)
        yield circle(1430, 790, 138)
        yield rect(1325, 1120, 230, 265)
        table = placement.table
        yield rect(table + 600, 575, 1920, 900)
        for u in (865, 1715):
            yield rect(table + u, 70, 510, 440)
            yield rect(table + u, 1535, 510, 440)
        for u in (100, 2580):
            yield rect(table + u, 760, 445, 530)
        yield circle(table + 1550, 1025, 130)
    elif kind == "bedroom":
        yield rect(0, 30, 2060, 1640)
        yield rect(30, 45, 126, 1610)
        yield rect(226, 120, 402, 668)
        yield rect(226, 915, 402, 668)
        for u in (710, 785):
            yield line(u, 30, u, 1670)
        yield rect(2320, 0, 530, 1700)
        for v in (0, 565, 1130):
            yield line(2320, v, 2850, v + 565)
            yield line(2850, v, 2320, v + 565)
            if v:
                yield line(2320, v, 2850, v)
    elif kind == "study":
        yield rect(0, 0, 406, 1700)
        for v in range(340, 1700, 340):
            yield line(0, v, 406, v)
        yield rect(770, 0, 1860, 750)
        yield rect(1400, 100, 575, 295)
        yield line(1410, 502, 1965, 502)
        yield rect(1390, 866, 565, 536)
        yield rect(1390, 1320, 565, 130)
        yield circle(2360, 294, 106)
    elif kind == "bathroom":
        yield rect(0, 0, 1440, 708)
        yield line(0, 0, 1440, 708)
        yield line(1440, 0, 0, 708)
        yield circle(710, 354, 58)
        yield rect(0, 820, 440, 770)
        yield rect(55, 895, 330, 640)
        yield circle(226, 1210, 36)
        yield rect(1260, 960, 180, 475)
        yield circle(1020, 1195, 238)
        yield circle(1020, 1195, 173)
    elif kind == "kitchen":
        yield rect(0, 0, 1440, 488)
        yield rect(92, 40, 745, 403)
        yield circle(226, 241, 46)
        yield rect(940, 488, 500, 1100)
        for v in (816, 1250):
            yield circle(1190, v, 158)
            yield circle(1190, v, 115)
        yield rect(0, 974, 574, 614)
        yield line(0, 1096, 574, 1096)

    size = min(225, label_w / len(room["name"]))
    yield Mark("text", "text", (x, label_y - 102, room["name"], size), room["id"])
    area = f'{room["area"]:.2f} m²'
    yield Mark("text", "text", (x, label_y + 130, area, min(171, label_w / 5.5)), room["id"])


def _marks(plan, placements):
    w, h = plan["width"], plan["depth"]
    edge, t = EXTERIOR, PARTITION
    living = plan["rooms"][0]
    row_y = int(living["y"] - living["h"] / 2)
    yield Mark("rect", "wall", (0, 0, edge, row_y))
    yield Mark("rect", "wall", (w - edge, 0, edge, row_y))
    for x in (0, w - edge):
        yield from _glazed(x, row_y, living["h"], vertical=True)
        yield Mark("rect", "wall", (x, h - edge, edge, edge))
    north_axes = [0]
    for room, door, placement in zip(plan["rooms"], plan["doors"], placements, strict=True):
        band = room["band"]
        x, y = int(room["x"] - room["w"] / 2), int(room["y"] - room["h"] / 2)
        if band != "living":
            outside_y = 0 if band == "north" else h - edge
            yield from _glazed(x, outside_y, room["w"])
            if x > edge:
                if band == "north":
                    yield Mark("rect", "wall", (x - t, 0, t, row_y))
                    north_axes.append(x - t // 2)
                else:
                    yield Mark("rect", "wall", (x - t, y - t, t, h - y + t))
        yield from _place(room, placement)
        yield from _door(door, band)
    north_axes.append(w)
    for x1, x2 in zip(north_axes, north_axes[1:]):
        yield Mark("dim", "dim", (x1, 0, x2, 0, -790))
    yield Mark("dim", "dim", (0, 0, w, 0, -1200))
    axis = row_y - t // 2
    yield Mark("dim", "dim", (0, axis, 0, 0, -805))
    yield Mark("dim", "dim", (0, h, 0, axis, -805))
    yield Mark("dim", "dim", (w, h, w, 0, w + 525))


def _dimension_params(values):
    x1, y1, x2, y2, z = values
    vertical = x1 == x2
    length = y1 - y2 if vertical else x2 - x1
    baseline = x1 if vertical else y1
    text_size = min(176, length / (len(str(length)) * .64))
    return vertical, length, baseline, text_size


def _svg(mark: Mark, index: int):
    _, _, _, color, weight = LAYERS[mark.layer]
    meta = f'data-id="e{index}" data-layer="{mark.layer}"'
    if mark.target:
        meta += f' data-target="{mark.target}"'
    stroke = f'stroke="{color}" stroke-width="{weight}"'
    x, y, *rest = [round(v, 2) if isinstance(v, float) else v for v in mark.values]
    if mark.kind == "text":
        label, size = rest
        fill = "#5b7881" if label.endswith(" m²") else color
        return (f'<text {meta} fill="{fill}" text-anchor="middle" x="{x}" y="{y + size * .34:.2f}" '
                f'font-size="{size}" font-weight="500">{escape(label)}</text>')
    if mark.kind == "rect":
        w, h = rest
        fill = color if mark.layer in {"wall", "door"} else "none"
        radius = min(45, w / 4, h / 4) if mark.layer == "furniture" else 0
        return (f'<rect {meta} {stroke} fill="{fill}" x="{x}" y="{y}" width="{w}" '
                f'height="{h}" rx="{radius}"/>')
    if mark.kind == "line":
        return f'<path {meta} {stroke} fill="none" d="M{x} {y}L{rest[0]} {rest[1]}"/>'
    if mark.kind == "circle":
        return f'<circle {meta} {stroke} fill="none" cx="{x}" cy="{y}" r="{rest[0]}"/>'
    if mark.kind == "arc":
        r, sign = rest
        return (f'<path {meta} {stroke} fill="none" '
                f'd="M{x+r} {y}A{r} {r} 0 0 {int(sign>0)} {x} {y+sign*r}"/>')
    vertical, length, origin, size = _dimension_params(mark.values)
    z = rest[-1]
    direction = 1 if z > origin else -1
    tail = origin - z + direction * 40
    transform = f"translate({z} {y}) rotate(-90)" if vertical else f"translate({x} {z})"
    return (
        f'<g {meta} {stroke} fill="none" transform="{transform}">'
        f'<path d="M0 {tail}V{direction*68} M{length} {tail}V{direction*68} M-45 0H{length+45}"/>'
        f'<path stroke-width="24" d="M-47 47l94 -94 M{length-47} 47l94 -94"/>'
        f'<text fill="{color}" stroke="none" text-anchor="middle" x="{length/2}" '
        f'y="-64" font-size="{size:.2f}" font-weight="500">{length}</text></g>'
    )


def _draft(plan):
    placements = [_placement(room, door["maxWidth"])
                  for room, door in zip(plan["rooms"], plan["doors"], strict=True)]
    return list(_marks(plan, placements)), placements


def _scene(plan, marks, placements):
    # Keep the drawing's top-left origin. The sheet Y axis is scene Z, in mm.
    walls, windows = [], []
    for mark in marks:
        if mark.kind != "rect" or mark.layer not in ("wall", "window"):
            continue
        x, z, w, d = mark.values
        box = {"x": x, "z": z, "w": w, "d": d}
        if mark.layer == "window":
            windows.append(box)
        else:
            if mark.target:
                box["door"] = mark.target
            walls.append(box)
    furniture = [
        {"room": room["id"], "kind": room["kind"], "x": p.fx, "z": p.fy,
         "scale": p.scale, "table": p.table}
        for room, p in zip(plan["rooms"], placements, strict=True)
    ]
    return {"walls": walls, "windows": windows, "furniture": furniture}


def preview(plan):
    marks, placements = _draft(plan)
    svg = "".join(_svg(mark, i) for i, mark in enumerate(marks))
    return {"svg": svg, "count": len(marks), "scene": _scene(plan, marks, placements),
            "viewBox": [-1230, -1620, plan["width"] + 2080, plan["depth"] + 2420]}


def export(plan):
    import ezdxf
    from ezdxf import zoom
    from ezdxf.enums import TextEntityAlignment

    # Layer 0 and Defpoints are also present in standard DXF files.
    doc = ezdxf.new("R2010", setup=True, units=4)
    doc.styles.add("ZH", font="msyh.ttc")
    for name, aci, lineweight, _, _ in LAYERS.values():
        doc.layers.add(name, color=aci, lineweight=lineweight)
    model = doc.modelspace()
    objects, _ = _draft(plan)
    lengths = []

    def xy(x, y):
        return x, plan["depth"] - y

    for mark in objects:
        layer = LAYERS[mark.layer][0]
        attrs = {"layer": layer}
        x, y, *rest = mark.values
        if mark.kind == "rect":
            w, h = rest
            model.add_lwpolyline(
                [xy(x, y), xy(x+w, y), xy(x+w, y+h), xy(x, y+h)],
                close=True, dxfattribs=attrs)
        elif mark.kind == "line":
            model.add_line(xy(x, y), xy(*rest), dxfattribs=attrs)
        elif mark.kind == "circle":
            model.add_circle(xy(x, y), rest[0], dxfattribs=attrs)
        elif mark.kind == "arc":
            radius, sign = rest
            start = 0 if sign < 0 else 270
            model.add_arc(xy(x, y), radius, start, start + 90, dxfattribs=attrs)
        elif mark.kind == "text":
            text, size = rest
            entity = model.add_text(text, height=size * .8, dxfattribs={**attrs, "style": "ZH"})
            entity.set_placement(xy(x, y), align=TextEntityAlignment.MIDDLE_CENTER)
        else:
            x2, y2, z = rest
            vertical, length, _, size = _dimension_params(mark.values)
            dim = model.add_linear_dim(
                base=xy(z, y) if vertical else xy(x, z),
                p1=xy(x, y), p2=xy(x2, y2), angle=90 if vertical else 0,
                dimstyle="EZDXF", dxfattribs=attrs,
                override={"dimtxt": size * .76, "dimasz": min(70, length * .2), "dimdec": 0,
                          "dimexo": 40, "dimexe": 68, "dimgap": 42, "dimscale": 1.0,
                          "dimlfac": 1.0, "dimtix": 1},
            )
            dim.render()
            lengths.append(length)
    zoom.extents(model, factor=1.10)
    stream = StringIO()
    doc.write(stream)
    text = stream.getvalue()
    # Read the serialized file back, including the anonymous dimension blocks.
    check = ezdxf.read(StringIO(text))
    dimensions = check.modelspace().query("DIMENSION")
    if (len(check.modelspace()) != len(objects) or len(dimensions) != len(lengths)
            or any(not isclose(dim.get_measurement(), length, abs_tol=.001)
                   or not len(check.blocks[dim.dxf.geometry])
                   for dim, length in zip(dimensions, lengths)) or check.audit().errors):
        raise ValueError("DXF 回读校验失败，未导出。请保留工程并重试。")
    return text.encode("utf-8")
