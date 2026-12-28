"""Synthetic two-room trace. All layout and edit operations run offline."""
from copy import deepcopy
import json
from xml.etree import ElementTree as ET

import pytest

from backend import furniture_edit, trace_studio as studio


def _rect(x, z, u, v):
    return [[x, z, u, z, u, v, x, v]]


@pytest.fixture
def project():
    return studio.build(dict(
        width=1200, height=900, mmPerPixel=8,
        paths=dict(wall=[_rect(20, 20, 1180, 880) + _rect(40, 40, 1160, 860),
                         _rect(40, 395, 200, 414), _rect(300, 395, 1160, 414)],
                   door=[_rect(200, 395, 300, 397), _rect(200, 412, 300, 414)],
                   window=[], detail=[]),
        doors=[dict(x=200, y=398, r=100, axis="x", sx=1, sy=-1, score=.9)],
    ))


def _item(plan, kind):
    return next(f for f in plan["furniture"] if f["kind"] == kind)


def _change(project, kind, **args):
    plan, shape = project
    op = "rotate_furniture" if "turns" in args else "move_furniture"
    return studio.edit(plan, shape, dict(op=op, target=_item(plan, kind)["id"], **args))


@pytest.mark.parametrize("turn,rect", [
    (0, (2170, 0, 830, 2050)), (1, (0, 2170, 2050, 830)),
    (2, (0, 0, 830, 2050)), (3, (0, 0, 2050, 830)),
])
def test_lounge_transforms(turn, rect):
    w, d = (2050, 3000) if turn % 2 else (3000, 2050)
    group = dict(kind="lounge", turn=turn, x=100, z=30, w=w, d=d)
    rug, tv, sofa, table = furniture_edit._parts([group])
    assert [i["kind"] for i in (rug, tv, sofa, table)] == ["rug", "tv", "sofa", "coffee"]
    assert (sofa["x"] - 100, sofa["z"] - 30, sofa["w"], sofa["d"]) == rect
    assert not any(furniture_edit._overlap(sofa, piece) for piece in (tv, table))


def test_legacy_import_and_scene_share_furniture_order(project):
    plan, shape = project
    legacy = deepcopy(plan)
    legacy.pop("furniture")
    restored, _ = studio.check(legacy)
    assert restored == plan
    view = studio.present(plan, shape)["drawing"]
    items = plan["furniture"]
    assert items == view["scene"]["furniture"]
    assert len({item["id"] for item in items}) == len(items)
    assert items[0]["kind"] == "rug" and _item(plan, "sofa")["name"] == "沙发"
    svg = ET.fromstring("<svg>" + view["svg"] + "</svg>")
    assert [group.get("data-id") for group in svg if group.get("data-layer") == "furniture"] == [
        f"fit-{i}" for i in range(len(items))]


@pytest.mark.parametrize("turns", [-1, 1, 2])
def test_rotation_isolated_reopens_and_preserves_automatic_furniture(project, turns):
    plan, shape = project
    before = deepcopy(plan)
    updated = _change(project, "sofa", turns=turns)
    assert plan == before
    old, new = _item(plan, "sofa"), _item(updated, "sofa")
    assert new["turn"] == (old["turn"] + turns) % 4
    if turns % 2:
        assert (new["w"], new["d"]) == (old["d"], old["w"])
    else:
        assert (new["x"], new["z"]) == (old["x"], old["z"])
    for item in plan["furniture"]:
        if item != old:
            assert item in updated["furniture"]
            assert item["kind"] == "rug" or not furniture_edit._overlap(new, item)
    assert studio.check(json.loads(json.dumps(updated))) == (updated, shape)


def test_move_over_rug_survives_unrelated_door_edit(project):
    plan, shape = project
    moved = _change(project, "coffee", dx=100, dz=-90)
    old, new = _item(plan, "coffee"), _item(moved, "coffee")
    assert (new["x"], new["z"]) == (old["x"] + 100, old["z"] - 90)
    assert furniture_edit._overlap(new, _item(moved, "rug"))
    revised = studio.edit(moved, shape, dict(op="move_door", target="D01", delta=150))
    assert new in revised["furniture"]
    assert studio.check(revised)[0] == revised


def test_odd_dimensions_keep_exact_center_through_quarter_turns(project):
    plan, shape = project
    old = _item(plan, "coffee")
    rotated = _change(project, "coffee", turns=1)
    new = _item(rotated, "coffee")
    assert old["x"] + old["w"] / 2 == new["x"] + new["w"] / 2
    assert old["z"] + old["d"] / 2 == new["z"] + new["d"] / 2
    assert studio.check(rotated)[0] == rotated
    reverted = _change((rotated, shape), "coffee", turns=-1)
    assert _item(reverted, "coffee") == old


def test_door_cannot_displace_a_manually_placed_bed(project):
    plan, shape = project
    bed = _item(plan, "bed")
    moved = _change(project, "bed", dx=4700 - bed["x"], dz=1250 - bed["z"])
    with pytest.raises(ValueError, match="门扇"):
        studio.edit(moved, shape, dict(op="move_door", target="D01", delta=3400))
    assert studio.check(moved)[0] == moved


@pytest.mark.parametrize("kind,command", [
    ("rug", dict(turns=1)), ("sofa", dict(turns=0)), ("sofa", dict(turns=True)),
    ("sofa", dict(dx=-900, dz=0)), ("sofa", dict(dx=-9000, dz=0)),
    ("coffee", dict(dx=0, dz=-1500)), ("coffee", dict(dx=0, dz=0)),
    ("coffee", dict(dx=False, dz=20)), ("coffee", dict(dx=50.5, dz=20)),
])
def test_invalid_operations_and_collisions_are_rejected(project, kind, command):
    with pytest.raises(ValueError):
        _change(project, kind, **command)


@pytest.mark.parametrize("field,value", [
    ("kind", "wardrobe"), ("id", "F999"), ("w", 1), ("turn", -1),
    ("x", -500), ("room", "R99"), ("name", "<script>"),
])
def test_untrusted_display_list_is_rebuilt_on_import(project, field, value):
    plan = _change(project, "sofa", turns=1)
    _item(plan, "sofa")[field] = value
    with pytest.raises(ValueError):
        studio.check(plan)


def test_matching_invalid_pose_and_display_data_still_rejected(project):
    plan = _change(project, "sofa", turns=1)
    sofa = _item(plan, "sofa")
    sofa["x"] = plan["furnitureEdits"][sofa["id"]]["x"] = 0
    with pytest.raises(ValueError):
        studio.check(plan)
