"""Synthetic linework for testing door sweeps independently of PDF rendering."""
from itertools import product
import json

import cv2
import numpy as np
import pytest

from backend.trace_doors import detect_doors


@pytest.mark.parametrize("stroke", [1, 2, 4])
def test_recover_all_hinge_quadrants_and_both_opening_axes(stroke):
    mask = np.zeros((720, 1400), np.uint8)
    expected = []
    for i, (sx, sy, axis) in enumerate(product((1, -1), (1, -1), ("x", "y"))):
        x, y = 170 + i % 4 * 350, 170 + i // 4 * 350
        radius = 40 + i * 17
        start = {(1, 1): 0, (-1, 1): 90, (-1, -1): 180, (1, -1): 270}[sx, sy]
        cv2.ellipse(mask, (x, y), (radius, radius), 0, start, start + 90, 255, stroke)
        tip = (x, y + sy * radius) if axis == "x" else (x + sx * radius, y)
        cv2.line(mask, (x, y), tip, 255, stroke)
        expected.append((x, y, radius, sx, sy, axis))

    before = mask.copy()
    result = detect_doors(mask)
    assert np.array_equal(mask, before)
    assert result == json.loads(json.dumps(result, allow_nan=False))
    assert len(result) == len(expected)
    for x, y, radius, sx, sy, axis in expected:
        door = min(result, key=lambda d: abs(d["x"] - x) + abs(d["y"] - y))
        assert door["x"] == pytest.approx(x, abs=2)
        assert door["y"] == pytest.approx(y, abs=2)
        assert door["r"] == pytest.approx(radius, abs=2)
        assert (door["sx"], door["sy"], door["axis"]) == (sx, sy, axis)
        assert 0 < door["score"] <= 1


def test_double_stroke_leaf_and_a_drawn_threshold_are_one_door():
    mask = np.zeros((600, 1400), np.uint8)
    cv2.rectangle(mask, (597, 210), (603, 320), 255, 2)
    cv2.ellipse(mask, (600, 320), (110, 110), 0, 270, 360, 255, 2)
    cv2.rectangle(mask, (600, 319), (710, 339), 255, 2)
    cv2.rectangle(mask, (200, 319), (599, 339), 255, -1)
    cv2.rectangle(mask, (711, 319), (1150, 339), 255, -1)
    door, = detect_doors(mask)
    assert (door["sx"], door["sy"], door["axis"]) == (1, -1, "x")
    assert (door["x"], door["y"], door["r"]) == pytest.approx((600, 320, 110), abs=2)


def test_isolated_arcs_lines_fixtures_and_text_are_not_doors():
    mask = np.zeros((800, 1400), np.uint8)
    cv2.ellipse(mask, (230, 230), (110, 110), 0, 0, 90, 255, 3)
    cv2.line(mask, (450, 220), (560, 220), 255, 3)
    cv2.rectangle(mask, (700, 120), (850, 260), 255, 5)
    cv2.circle(mask, (1100, 220), 85, 255, 2)
    cv2.line(mask, (1100, 135), (1100, 305), 255, 2)
    cv2.line(mask, (1015, 220), (1185, 220), 255, 2)
    cv2.ellipse(mask, (260, 520), (125, 95), 0, 0, 360, 255, 3)
    cv2.line(mask, (135, 520), (385, 520), 255, 3)
    cv2.putText(mask, "CAD 32.8m", (540, 570), cv2.FONT_HERSHEY_SIMPLEX, 3, 255, 4)
    assert detect_doors(mask) == []


def test_empty_and_narrow_crop():
    assert detect_doors(np.zeros((900, 1400), np.uint8)) == []
    assert detect_doors(np.full((88, 1400), 255, np.uint8)) == []
