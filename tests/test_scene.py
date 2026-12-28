"""The 3D descriptor must exactly locate the objects in the delivered drawing."""
from copy import deepcopy
from io import StringIO
import json
from xml.etree import ElementTree as ET

import ezdxf
import pytest

from backend.geometry import create_plan, drawing, edit_plan, export_dxf


LAYOUTS = [
    (),                             # A01, all private rooms along the north wall
    (6500, 5600, 2, 1, True),       # compact southern bathroom/kitchen
    (12231, 8437, 3, 2, True),      # both rows, odd width and depth
    (24000, 18000, 1, 1, False),    # largest footprint, no study
]


def _svg_rect(element):
    return tuple(float(element.get(k)) for k in ("x", "y", "width", "height"))


def _footprint(box):
    return tuple(box[k] for k in ("x", "z", "w", "d"))


@pytest.mark.parametrize("args", LAYOUTS)
def test_scene_uses_exact_svg_and_dxf_rectangles(args):
    plan = create_plan(*args)
    original = deepcopy(plan)
    data = drawing(plan)
    scene = json.loads(json.dumps(data["scene"], allow_nan=False))
    assert set(scene) == {"walls", "windows", "furniture"}
    svg = ET.fromstring(f'<svg>{data["svg"]}</svg>')
    cad = ezdxf.read(StringIO(export_dxf(plan).decode("utf-8"))).modelspace()
    assert len(svg) == data["count"] == len(cad)
    assert plan == original
    for layer in ("wall", "window"):
        boxes = scene[layer + "s"]
        rects = svg.findall(f'rect[@data-layer="{layer}"]')
        outlines = list(cad.query(f'LWPOLYLINE[layer=="A-{layer.upper()}"]'))
        assert boxes and len(boxes) == len(rects) == len(outlines)
        for box, rect, polyline in zip(boxes, rects, outlines):
            x, z, w, d = _footprint(box)
            assert _svg_rect(rect) == (x, z, w, d)
            assert 0 <= x < x + w <= plan["width"]
            assert 0 <= z < z + d <= plan["depth"]
            assert list(polyline.get_points("xy")) == [
                (x, plan["depth"] - z), (x + w, plan["depth"] - z),
                (x + w, plan["depth"] - z - d), (x, plan["depth"] - z - d),
            ]
            if rect.get("data-target"):
                assert layer == "wall" and box["door"] == rect.get("data-target")
            else:
                assert set(box) == {"x", "z", "w", "d"}
    assert len(scene["windows"]) == len(plan["rooms"]) + 1


@pytest.mark.parametrize("args", LAYOUTS)
def test_furniture_transforms_match_svg_symbols(args):
    plan = create_plan(*args)
    data = drawing(plan)
    furniture = data["scene"]["furniture"]
    svg = ET.fromstring(f'<svg>{data["svg"]}</svg>')
    rectangles = {_svg_rect(el) for el in svg.findall('rect[@data-layer="furniture"]')}
    # Each local rectangle is a recognisable part of its room's symbol.
    anchors = {
        "living": (2170, 0, 825, 2050),
        "bedroom": (0, 30, 2060, 1640),
        "study": (770, 0, 1860, 750),
        "bathroom": (0, 0, 1440, 708),
        "kitchen": (940, 488, 500, 1100),
    }
    assert len(furniture) == len(plan["rooms"])
    for f, room in zip(furniture, plan["rooms"]):
        assert set(f) == {"room", "kind", "x", "z", "scale", "table"}
        assert (f["room"], f["kind"]) == (room["id"], room["kind"])
        s = f["scale"]
        assert s > 0
        symbols = [anchors[f["kind"]]]
        if f["kind"] == "living":
            assert f["table"] > 3150
            symbols.append((f["table"] + 600, 575, 1920, 900))
        else:
            assert f["table"] == 0
        for u, v, width, height in symbols:
            values = (f["x"] + u * s, f["z"] + v * s, width * s, height * s)
            assert tuple(round(n, 2) for n in values) in rectangles


@pytest.mark.parametrize("args", LAYOUTS)
def test_door_gaps_match_plan_and_track_only_local_edits(args):
    plan = create_plan(*args)
    base = drawing(plan)["scene"]
    for door in plan["doors"]:
        key = door["id"]
        left, right = [w for w in base["walls"] if w.get("door") == key]
        assert left["z"] == right["z"] == door["y"] - left["d"] / 2
        assert left["d"] == right["d"]
        assert left["x"] + left["w"] == door["x"] - door["width"] / 2
        assert right["x"] == door["x"] + door["width"] / 2
        for op in (dict(op="move_door", target=key, delta=-50),
                   dict(op="resize_door", target=key, width=door["width"] - 50)):
            updated = drawing(edit_plan(plan, op))["scene"]
            expected = deepcopy(base)
            a, b = [w for w in expected["walls"] if w.get("door") == key]
            if op["op"] == "move_door":
                a["w"] -= 50
            b["x"] -= 50
            b["w"] += 50
            assert updated == expected


def test_a01_study_move_and_rename_are_reversible():
    plan = create_plan()
    moved = edit_plan(plan, {"op": "move_door", "target": "D03", "delta": 300})
    scene = drawing(moved)["scene"]
    assert [wall for wall in scene["walls"] if wall.get("door") == "D03"] == [
        {"door": "D03", "x": 4000, "z": 3800, "w": 1100, "d": 120},
        {"door": "D03", "x": 6000, "z": 3800, "w": 1300, "d": 120},
    ]
    renamed = edit_plan(moved, {"op": "rename_room", "target": "R03", "name": "阅读室"})
    assert drawing(renamed)["scene"] == scene
    reverted = edit_plan(renamed, {"op": "move_door", "target": "D03", "delta": -300})
    assert drawing(reverted)["scene"] == drawing(plan)["scene"]
