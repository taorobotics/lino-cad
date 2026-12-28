"""Synthetic enclosed rooms, with fixture marks and no raster or model required."""
from collections import Counter
from copy import deepcopy
from itertools import combinations
import json

import numpy as np
import pytest

from backend.trace_furniture import placements, _corner_counter


def _scene():
    walls = [dict(x=x, z=z, w=w, d=d) for x, z, w, d in [
        (0, 0, 9200, 150), (0, 7350, 9200, 150), (0, 0, 150, 7500), (9050, 0, 150, 7500),
        (3300, 150, 160, 2930), (5800, 150, 160, 2930), (7150, 150, 160, 2930),
    ]]
    scene = dict(floor=[0, 0, 9200, 0, 9200, 7500, 0, 7500], walls=walls,
                 windows=[dict(x=350, z=150, w=1250, d=90)])
    marks = [[[606, 50, 664, 50, 664, 110, 606, 110]],
             [[838, 45, 890, 45, 890, 205, 838, 205]]]
    trace = dict(paths={"detail": marks}, doors=[], mmPerPixel=10)
    plan = dict(width=9200, depth=7500, doors=[], trace=trace)
    for start, x, end, width in [(150, 2290, 3300, 800), (3460, 4800, 5800, 800),
                                  (5960, 6300, 7150, 700), (7310, 7500, 9050, 740)]:
        plan["doors"].append(dict(axis="x", x=x + width / 2, y=3000, sx=1, sy=-1,
                                  width=width, left=x - start, right=end - x - width, thick=160))
        trace["doors"].append(dict(x=x / 10, y=300, r=width / 10, sx=1, sy=-1))
    return plan, scene


def _overlap(a, b):
    return (max(a["x"], b["x"]) < min(a["x"] + a["w"], b["x"] + b["w"])
            and max(a["z"], b["z"]) < min(a["z"] + a["d"], b["z"] + b["d"]))


def _check(items, plan, scene):
    assert items == json.loads(json.dumps(items, allow_nan=False))
    assert all(not _overlap(a, b) for a, b in combinations(items, 2))
    for item in items:
        assert 0 <= item["x"] < item["x"] + item["w"] <= plan["width"]
        assert 0 <= item["z"] < item["z"] + item["d"] <= plan["depth"]
        assert item["turn"] in range(4) and item["scale"] == 1 and item["table"] == 0
        assert item["room"].startswith("R")
        assert all(not _overlap(item, r) for r in scene["walls"] + scene["windows"])
        for door in plan["doors"]:
            r = door["width"]
            assert not _overlap(item, dict(x=door["x"] - r / 2, z=door["y"] - r, w=r, d=r))
            assert not _overlap(item, dict(x=door["x"] - r / 2 - door["left"], z=2920,
                                           w=door["left"] + r + door["right"], d=160))


def test_rooms_receive_furniture_without_changing_geometry():
    plan, scene = _scene()
    snapshot = deepcopy((plan, scene))
    items = placements(plan, scene)
    assert snapshot == (plan, scene)
    assert items == placements(plan, scene)
    counts = Counter(item["kind"] for item in items)
    assert counts["bed"] == 2
    assert counts["wardrobe"] >= 1
    assert all(counts[kind] == 1 for kind in ("lounge", "dining", "kitchenette", "vanity", "toilet"))
    _check(items, plan, scene)


def test_door_edit_preserves_furniture_clear_of_the_swing():
    plan, scene = _scene()
    baseline = placements(plan, scene)
    door = plan["doors"][1]
    door.update(x=door["x"] - 700, left=door["left"] - 700, right=door["right"] + 700)
    changed = placements(plan, scene)
    _check(changed, plan, scene)
    swept = dict(x=door["x"] - 460, z=2100, w=920, d=1430)
    assert all(item in changed for item in baseline if not _overlap(item, swept))


def test_do_not_guess_plumbing_from_a_room_size_alone():
    plan, scene = _scene()
    plan["trace"]["paths"]["detail"] = []
    assert not {"kitchenette", "vanity", "toilet"} & {i["kind"] for i in placements(plan, scene)}


def test_tiny_or_unusable_spaces_are_left_empty():
    plan, scene = _scene()
    scene["floor"] = [0, 0, 710, 0, 710, 580, 0, 580]
    assert placements(plan, scene) == []


@pytest.mark.parametrize("transpose", [False, True])
def test_corner_needs_both_fixture_outlines_and_an_unobstructed_return(transpose):
    # A long, narrow hob symbol and a separate sink near the perpendicular wall.
    def fixture(x, z, w, d):
        if transpose:
            x, z, w, d = z, x, d, w
        def ring(a, b, u, v):
            return [a, b, a+u, b, a+u, b+v, a, b+v]
        return [ring(x, z, w, d)] + [ring(x+i, z+3, 5, 6) for i in (3, 13, 23)]

    x, z, w, d = (240, 1320, 1800, 560) if transpose else (1320, 240, 560, 1800)
    item = dict(kind="kitchenette", x=x, z=z, w=w, d=d, turn=2 if transpose else 1)
    free = np.ones((55, 55), dtype=bool)
    trace = dict(mmPerPixel=10, paths={"detail": [fixture(140, 85, 40, 76)]})
    assert _corner_counter(item, trace, free, 40) == [item]
    trace["paths"]["detail"].append(fixture(50, 3, 58, 50))
    hob, sink = _corner_counter(item, trace, free, 40)
    assert (hob["kind"], sink["kind"]) == ("cooktop", "sink")
    assert sink["turn"] == (3 if transpose else 0)
    assert not _overlap(hob, sink)
    free[0:12, 10:32] = False
    assert _corner_counter(item, trace, free.T if transpose else free, 40) == [item]
