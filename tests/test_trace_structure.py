"""Synthetic geometry only. No source images or specific sample layouts required."""
from copy import deepcopy
import json

import cv2 as cv
import numpy as np
import pytest

from backend.trace_structure import structure


def _rect(left, top, right, bottom):
    return [[left, top, right, top, right, bottom, left, bottom]]


def _drawing():
    exterior = [40, 50, 660, 50, 660, 190, 1150, 190, 1150, 860, 40, 860]
    interior = [65, 75, 635, 75, 635, 215, 1125, 215, 1125, 835, 65, 835]
    return {
        "width": 1200, "height": 900, "mmPerPixel": 8,
        "doors": [
            dict(x=240, y=432, r=110, sx=1, sy=-1, axis="x", score=.92),
            dict(x=780, y=433, r=100, sx=-1, sy=-1, axis="x", score=.92),
        ],
        "paths": {
            "wall": [
                [exterior, interior], _rect(65, 430, 240, 449), _rect(350, 430, 680, 449),
                _rect(780, 430, 1125, 449), _rect(460, 449, 479, 836),
            ],
            "window": [_rect(115, 50, 330, 52), _rect(115, 72, 330, 74)],
            "detail": [_rect(810, 525, 860, 577), _rect(900, 640, 933, 660)],
            "door": [_rect(a, y, b, y + 2) for a, b in ((240, 350), (680, 780)) for y in (430, 447)],
        },
    }


def _assert_isolated(source, geometry):
    occupied = np.zeros((source["height"], source["width"]), np.uint8)
    for group in ("walls", "windows"):
        for rect in geometry[group]:
            x, z, w, d = (rect[key] for key in ("x", "z", "w", "d"))
            assert w > 0 and d > 0
            assert 0 <= x < x + w <= source["width"]
            assert 0 <= z < z + d <= source["height"]
            assert not occupied[z:z+d, x:x+w].any()
            occupied[z:z+d, x:x+w] = 1
    for door, run in zip(source["doors"], geometry["runs"], strict=True):
        axis = door["axis"]
        a, b = sorted((door[axis], door[axis] + door["s" + axis] * door["r"]))
        assert run["start"] <= a < b <= run["end"]
        assert run["thick"] > 0
        top, bottom = [round(run["cross"] + k * run["thick"]) for k in (-.5, .5)]
        view = occupied if axis == "x" else occupied.T
        assert not view[top:bottom, round(run["start"]):round(run["end"])].any()
        view[top:bottom, round(run["start"]):round(run["end"])] = 2
    return occupied


def test_nonrectangular_floor_windows_and_clean_interior():
    source = _drawing()
    before = deepcopy(source)
    shape = structure(source)
    assert source == before
    assert json.loads(json.dumps(shape, allow_nan=False)) == shape
    floor = np.array(shape["floor"], np.int32).reshape(-1, 2)
    assert len(floor) >= 6
    assert cv.pointPolygonTest(floor, (800, 100), False) < 0
    assert cv.pointPolygonTest(floor, (500, 100), False) > 0
    assert cv.pointPolygonTest(floor, (800, 400), False) > 0
    assert any(box["x"] <= 130 and box["w"] >= 180 for box in shape["windows"])
    occupied = _assert_isolated(source, shape)
    assert not occupied[505:700, 770:970].any()
    assert occupied[640, 470]


def test_dynamic_runs_stop_at_perpendicular_walls():
    source = _drawing()
    shape = structure(source)
    _assert_isolated(source, shape)
    left, right = shape["runs"]
    assert left["cross"] == right["cross"] == 440
    assert left["thick"] == right["thick"] == 20
    assert left["start"] == pytest.approx(65, abs=1)
    assert left["end"] == 460
    assert right["start"] == 480
    assert right["end"] == pytest.approx(1125, abs=1)


def test_adjacent_doors_share_one_pier_without_overlapping():
    source = _drawing()
    source["paths"]["wall"].pop()
    shape = structure(source)
    _assert_isolated(source, shape)
    left, right = shape["runs"]
    assert 350 <= left["end"] <= right["start"] <= 680
    assert left["end"] == right["start"] == 515


def test_transpose_exchanges_door_axes_and_preserves_limits():
    source = _drawing()
    original = structure(source)
    source["width"], source["height"] = source["height"], source["width"]
    for layer in source["paths"].values():
        for poly in layer:
            for ring in poly:
                ring[::2], ring[1::2] = ring[1::2], ring[::2]
    for door in source["doors"]:
        door["x"], door["y"] = door["y"], door["x"]
        door["sx"], door["sy"] = door["sy"], door["sx"]
        door["axis"] = "y"
    transposed = structure(source)
    assert original["runs"] == transposed["runs"]
    _assert_isolated(source, transposed)


def test_missing_main_outline_is_not_fabricated():
    source = _drawing()
    source["paths"] = {layer: [] for layer in source["paths"]}
    with pytest.raises(ValueError, match="外轮廓"):
        structure(source)


def test_exterior_door_without_threshold_does_not_erase_floor():
    source = _drawing()
    source["paths"] = dict(wall=[
        _rect(30, 40, 350, 59), _rect(450, 40, 1010, 59),
        _rect(30, 40, 49, 809), _rect(990, 40, 1010, 809), _rect(30, 790, 1010, 809),
    ], window=[], door=[], detail=[])
    source["doors"] = [dict(x=350, y=42, r=100, sx=1, sy=1, axis="x", score=1)]
    shape = structure(source)
    _assert_isolated(source, shape)
    assert cv.contourArea(np.array(shape["floor"], np.int32).reshape(-1, 2)) > 700_000
    assert shape["runs"][0]["cross"] == 50
    assert shape["runs"][0]["thick"] == 20
