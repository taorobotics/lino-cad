"""Integration checks for parametrisation, change isolation and native DXF."""
from collections import Counter
from copy import deepcopy
from io import StringIO
from itertools import combinations, product
import json
from xml.etree import ElementTree as ET

import ezdxf
from ezdxf.lldxf.tagwriter import TagCollector
import pytest

from backend.geometry import create_plan, drawing, edit_plan, export_dxf, validate_plan


def svg_entities(plan):
    data = drawing(plan)
    elements = ET.fromstring(f'<svg>{data["svg"]}</svg>')
    by_id = {e.attrib["data-id"]: e for e in elements}
    assert len(by_id) == len(elements) == data["count"]
    return by_id


def read_dxf(plan):
    doc = ezdxf.read(StringIO(export_dxf(plan).decode("utf-8")))
    assert doc.units == 4
    assert not doc.audit().errors
    return doc


def test_study_local_move_preserves_other_svg_entities():
    base = create_plan()
    before = deepcopy(base)
    revised = edit_plan(base, {"op": "move_door", "target": "D03", "delta": 300})
    assert base == before
    study = revised["doors"][2]
    assert (study["left"], study["width"], study["right"]) == (1100, 900, 1300)
    assert revised["rooms"] == before["rooms"]
    a, b = svg_entities(base), svg_entities(revised)
    assert a.keys() == b.keys()
    changed = [e for i, e in a.items() if ET.tostring(e) != ET.tostring(b[i])]
    assert {e.attrib["data-target"] for e in changed} == {"D03"}
    assert Counter(e.attrib["data-layer"] for e in changed) == {"dim": 3, "wall": 2, "door": 3}
    assert edit_plan(revised, {"op": "move_door", "target": "D03", "delta": -300}) == before


def test_export_keeps_native_entities_and_correct_anchor_points():
    base = create_plan()
    revised = edit_plan(base, {"op": "move_door", "target": "D03", "delta": 300})
    r0, r1 = read_dxf(base), read_dxf(revised)
    objects = r1.modelspace()
    assert len(objects) == len(r0.modelspace()) == drawing(base)["count"]
    assert {e.dxf.layer for e in objects} == {"A-WALL", "A-DOOR", "A-DIMS", "A-WINDOW", "A-TEXT", "A-FURN"}
    assert any(e.dxf.text == "书房" for e in objects.query("TEXT"))
    assert all(e.dxf.text == "<>" and len(r1.blocks[e.dxf.geometry]) for e in objects.query("DIMENSION"))
    assert len(objects.query("DIMENSION")) == sum(e.attrib["data-layer"] == "dim" for e in svg_entities(base).values())
    changed = [b for a, b in zip(r0.modelspace(), objects) if TagCollector.dxftags(a) != TagCollector.dxftags(b)]
    assert Counter(e.dxftype() for e in changed) == {"LWPOLYLINE": 3, "ARC": 1, "TEXT": 1, "DIMENSION": 3}
    swing, = [e for e in changed if e.dxftype() == "ARC"]
    assert tuple(swing.dxf.center) == (5100, 3800, 0)
    assert swing.dxf.radius == 900
    dims = [e for e in changed if e.dxftype() == "DIMENSION"]
    assert [e.get_measurement() for e in dims] == [1100, 900, 1300]
    assert [(e.dxf.defpoint2.x, e.dxf.defpoint3.x) for e in dims] == [
        (4000, 5100), (5100, 6000), (6000, 7300)]


def test_resize_keeps_left_hinge_and_rename_changes_label_only():
    base = create_plan()
    resize = edit_plan(base, {"op": "resize_door", "target": "D03", "width": 1000})
    before, after = base["doors"][2], resize["doors"][2]
    assert before["x"] - before["width"] / 2 == after["x"] - after["width"] / 2
    assert (after["left"], after["right"]) == (800, 1500)
    rename = edit_plan(resize, {"op": "rename_room", "target": "R03", "name": "活动室"})
    assert rename["doors"][2]["name"] == "活动室门"
    a, b = svg_entities(resize), svg_entities(rename)
    changed = [e for i, e in b.items() if ET.tostring(a[i]) != ET.tostring(e)]
    assert len(changed) == 1
    assert changed[0].text == "活动室" and changed[0].attrib["data-target"] == "R03"
    assert validate_plan(json.loads(json.dumps(rename))) is None


@pytest.mark.parametrize("args", [
    {"width": 6400}, {"depth": 20500}, {"width": 12000.7}, {"bedrooms": True},
    {"bathrooms": "2"}, {"study": 1}, {"bedrooms": 0}, {"bathrooms": 3},
    {"width": 6500, "bedrooms": 3, "study": True, "bathrooms": 2},
])
def test_bad_extents_or_configuration(args):
    with pytest.raises(ValueError):
        create_plan(**args)


@pytest.mark.parametrize("op", [
    {"op": "move_door", "target": "D03", "delta": 1700},
    {"op": "move_door", "target": "D03", "delta": -701},
    {"op": "move_door", "target": "D03", "delta": True},
    {"op": "resize_door", "target": "D03", "width": 3000},
    {"op": "resize_door", "target": "D03", "width": -1},
    {"op": "resize_door", "target": "D04", "width": 1200},
    {"op": "rename_room", "target": "R03", "name": "<svg>"},
    {"op": "rename_room", "target": "R03", "name": "卧室"},
    {"op": "move_door", "target": "R03", "delta": 10},
    {"op": "unknown"},
])
def test_invalid_operation_is_atomic(op):
    plan = create_plan()
    with pytest.raises(ValueError):
        edit_plan(plan, op)
    assert plan == create_plan()


@pytest.mark.parametrize(("collection", "field", "value"), [
    ("doors", "width", 10000), ("doors", "name", "伪造"), ("doors", "x", 10),
    ("doors", "id", "D02"), ("rooms", "name", "<script/>"), ("rooms", "area", 999),
    ("rooms", "w", 999), ("rooms", "band", "north"),
])
def test_import_rejects_tampered_derived_values(collection, field, value):
    plan = create_plan()
    plan[collection][0][field] = value
    for use in [validate_plan, drawing, export_dxf]:
        with pytest.raises(ValueError):
            use(plan)


def test_parameter_sweep_layout_geometry():
    for width, depth, beds, baths, study in product(
        [6500, 8101, 9999, 12000, 24000], [5600, 7351, 9600, 18000], [1, 2, 3], [1, 2], [False, True]
    ):
        try:
            p = create_plan(width, depth, beds, baths, study)
        except ValueError as exc:
            assert width < 10000 and "至少需要" in str(exc)
            continue
        validate_plan(p)
        assert len(p["rooms"]) == len(p["doors"]) == 2 + beds + baths + int(study)
        for r1, r2 in combinations(p["rooms"], 2):
            assert (2 * abs(r1["x"] - r2["x"]) >= r1["w"] + r2["w"]
                    or 2 * abs(r1["y"] - r2["y"]) >= r1["h"] + r2["h"])
        for room, door in zip(p["rooms"], p["doors"]):
            assert door["roomId"] == room["id"]
            assert door["left"] + door["width"] + door["right"] == room["w"]
            assert 0 < door["width"] <= door["maxWidth"] <= room["h"]
            assert min(door["left"], door["right"]) >= 100
            assert room["w"] / 2 <= room["x"] <= width - room["w"] / 2
            assert room["h"] / 2 <= room["y"] <= depth - room["h"] / 2
        svg_entities(p)


@pytest.mark.parametrize("args", [(6500, 5600, 2, 1, True), (12231, 8437, 3, 2, True), (24000, 18000, 1, 1, False)])
def test_round_trip_at_other_scales(args):
    p = create_plan(*args)
    doc = read_dxf(p)
    model = doc.modelspace()
    dimensions = [e.get_measurement() for e in model.query("DIMENSION")]
    assert p["width"] in dimensions
    assert any(abs(p["depth"] - length) < .001 for length in dimensions)
    assert len(model.query("ARC")) == len(p["doors"])
    assert len(model) == drawing(p)["count"]
