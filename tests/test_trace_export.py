"""Validate the DXF contract independently of OCR, vision and rendering."""
from copy import deepcopy
from io import StringIO
from itertools import product

import ezdxf
from ezdxf.lldxf import const
import pytest

from backend.trace_export import export_dxf


@pytest.fixture
def drawing():
    return {
        "width": 640, "height": 420, "mmPerPixel": 2.75,
        "paths": {
            "wall": [[
                [10, 10, 10, 215, 350, 215, 350, 10],
                [20, 20, 150, 20, 150, 205, 20, 205],
                [165, 20, 340, 20, 340, 205, 165, 205],
            ]],
            "window": [[[340, 100, 350, 100, 350, 200, 340, 200]]],
            "detail": [[[80, 300, 105, 300, 105, 340, 80, 340]]],
            "door": [[[360, 300, 460, 300, 460, 305, 360, 305]]],
        },
        "doors": [dict(x=360.5, y=300, r=100.5, sx=1, sy=-1, axis="x", score=.92)],
    }


def _read(drawing):
    before = deepcopy(drawing)
    data = export_dxf(drawing)
    assert before == drawing
    doc = ezdxf.read(StringIO(data.decode("utf-8")))
    audit = doc.audit()
    assert not audit.errors
    assert not audit.fixes
    return doc


@pytest.mark.parametrize("mm,units", [(0, 0), (2.75, 4), (10_000, 4)])
def test_layers_outline_and_associated_wall_fill(drawing, mm, units):
    drawing["mmPerPixel"] = mm
    doc = _read(drawing)
    assert doc.units == units
    model = doc.modelspace()
    assert {e.dxf.layer for e in model} == {
        "A-WALL", "A-WALL-FILL", "A-WINDOW", "A-DOOR", "A-DETAIL",
    }
    outlines = model.query("LWPOLYLINE")
    assert len(outlines) == 6
    assert all(e.closed and len(e) == 4 for e in outlines)
    scale = mm or 1
    outer = [(10, 410), (10, 205), (350, 205), (350, 410)]
    assert outlines[0].get_points("xy") == [(x * scale, y * scale) for x, y in outer]
    fill, = model.query("HATCH")
    assert fill.dxf.layer == "A-WALL-FILL"
    assert fill.dxf.solid_fill == 1 and fill.dxf.associative == 1
    assert fill.dxf.hatch_style == const.HATCH_STYLE_NORMAL
    assert len(fill.paths) == 3
    for i, path in enumerate(fill.paths):
        assert bool(path.path_type_flags & const.BOUNDARY_PATH_EXTERNAL) == (i == 0)
        assert path.is_closed
        assert path.source_boundary_objects == [outlines[i].dxf.handle]
        assert [(x, y) for x, y, _ in path.vertices] == outlines[i].get_points("xy")


def test_line_and_native_quarter_arc_for_every_orientation(drawing):
    doors = drawing["doors"] = [
        dict(x=170.5, y=230, r=105.5, sx=sx, sy=sy, axis=axis, score=1)
        for sx, sy, axis in product((-1, 1), (-1, 1), ("x", "y"))
    ]
    model = _read(drawing).modelspace()
    lines, arcs = model.query("LINE"), model.query("ARC")
    assert len(lines) == len(arcs) == len(doors)
    for d, leaf, arc in zip(doors, lines, arcs, strict=True):
        assert leaf.dxf.layer == arc.dxf.layer == "A-DOOR"
        scale = drawing["mmPerPixel"]
        x, y = d["x"] * scale, (drawing["height"] - d["y"]) * scale
        r = d["r"] * scale
        assert tuple(leaf.dxf.start) == tuple(arc.dxf.center) == (x, y, 0)
        assert arc.dxf.radius == r
        assert (arc.dxf.end_angle - arc.dxf.start_angle) % 360 == 90
        horizontal, vertical = (x + d["sx"] * r, y, 0), (x, y - d["sy"] * r, 0)
        assert tuple(leaf.dxf.end) == (vertical if d["axis"] == "x" else horizontal)
        for point in (horizontal, vertical):
            assert any(tuple(p) == pytest.approx(point) for p in (arc.start_point, arc.end_point))


def test_explicit_closure_is_exported_only_once(drawing):
    drawing["paths"]["door"] = [[[0, 0, 0, 0, 639, 0, 0, 419, 0, 0]]]
    doc = _read(drawing)
    polygon, = doc.modelspace().query('LWPOLYLINE[layer=="A-DOOR"]')
    assert polygon.closed and len(polygon) == 3


@pytest.mark.parametrize("field,value", [
    ("width", 0), ("height", 1401), ("width", True), ("height", 1.0),
    ("mmPerPixel", -1), ("mmPerPixel", 10001), ("mmPerPixel", float("nan")),
    ("mmPerPixel", float("inf")), ("mmPerPixel", "1"), ("mmPerPixel", False),
    ("paths", {}), ("paths", None), ("doors", {}), ("doors", [[]]),
    ("unknown", 0), ("svg", "<svg/>"),
])
def test_reject_invalid_drawing_fields(drawing, field, value):
    drawing[field] = value
    with pytest.raises(ValueError):
        export_dxf(drawing)


@pytest.mark.parametrize("field,value", [
    ("r", 0), ("r", -5), ("r", float("nan")), ("r", float("inf")),
    ("x", -1), ("x", 590), ("y", 80), ("y", 420), ("y", None),
    ("sx", 0), ("sx", True), ("sy", 1.0), ("axis", "z"), ("axis", []),
    ("score", -1), ("score", 1.2), ("score", {}), ("extra", 1),
])
def test_reject_invalid_door_fields(drawing, field, value):
    drawing["doors"][0][field] = value
    with pytest.raises(ValueError):
        export_dxf(drawing)


@pytest.mark.parametrize("polygons", [
    [None], [[]], [[[]]], [[1]], [1, 2, 3], [[[1, 2, 3, 4]]],
    [[[1, 2, 3, 4, 5, 6, 7]]], [[[0, 0, 0, 0, 0, 0]]], [[[1, 2, 3, 4, 5, 6]]],
    [[[0, 0, 640, 0, 0, 10]]], [[[0, 0, 10, 0, 0, 420]]],
    [[[0, 0, -1, 0, 0, 10]]], [[[False, 0, 10, 0, 0, 10]]],
    [[[0, 0, 10.0, 0, 0, 10]]], [[[0, 0, 10, 0, 0, float("nan")]]],
    [[[0, 0, 10, 0, 0, 10], [20, 20, 30, 20, 20, 30]]],
])
def test_reject_invalid_contours(drawing, polygons):
    drawing["paths"]["wall"] = polygons
    with pytest.raises(ValueError):
        export_dxf(drawing)


def test_global_budgets_and_nonempty_geometry(drawing):
    drawing["doors"] *= 65
    with pytest.raises(ValueError, match="64"):
        export_dxf(drawing)
    drawing["doors"] = []
    drawing["paths"]["detail"] *= 3000
    with pytest.raises(ValueError, match="3000"):
        export_dxf(drawing)
    drawing["paths"]["detail"] = [[[0, 0, 1, 0, 0, 1] * 10000]]
    with pytest.raises(ValueError, match="30000"):
        export_dxf(drawing)
    drawing["paths"] = {layer: [] for layer in drawing["paths"]}
    with pytest.raises(ValueError, match="没有"):
        export_dxf(drawing)
