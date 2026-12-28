"""Check SVG footprints against the same rotated bounds used in the 3D view."""
from xml.etree import ElementTree as ET

import pytest

from backend.furniture_symbols import symbols


SIZES = {"bed": (2060, 1640), "wardrobe": (530, 1650), "tv": (310, 1500),
         "sofa": (830, 2050), "coffee": (595, 1090), "rug": (2160, 1800),
         "dining": (1800, 1660), "kitchenette": (1850, 550), "toilet": (720, 430),
         "vanity": (700, 460), "cooktop": (1850, 550), "sink": (1040, 550)}


def placement(kind, turn=0):
    w, d = SIZES[kind]
    if turn % 2:
        w, d = d, w
    return dict(kind=kind, x=83, z=117, w=w*.92, d=d*.85, turn=turn,
                room='untrusted"><script/>', table=0, scale=1)


def test_svg_fragments_are_independent_and_in_order():
    assert symbols([]) == []
    items = [placement(kind) for kind in SIZES]
    groups = symbols(items)
    assert len(groups) == len(items) and groups == symbols(items)
    for i, fragment in enumerate(groups):
        g = ET.fromstring(fragment)
        assert g.tag == "g" and g.get("data-id") == f"fit-{i}"
        assert g.get("data-layer") == "furniture" and g.get("pointer-events") == "none"
        assert len(g) >= 3 and all(e.tag in {"rect", "path", "ellipse", "circle"} for e in g)
        assert "untrusted" not in fragment


@pytest.mark.parametrize("kind", SIZES)
@pytest.mark.parametrize("turn", range(4))
def test_rotated_corners(kind, turn):
    item = placement(kind, turn)
    group = ET.fromstring(symbols([item])[0])
    matrix = group.get("transform").removeprefix("matrix(").removesuffix(")")
    a, b, c, d, e, f = map(float, matrix.split())
    u, v = SIZES[kind]
    x, z = item["x"], item["z"]
    right, bottom = x+item["w"], z+item["d"]
    corners = [(x, z), (right, z), (right, bottom), (x, bottom)]
    for i, (s, t) in enumerate([(0, 0), (u, 0), (u, v), (0, v)]):
        assert (a*s+c*t+e, b*s+d*t+f) == pytest.approx(corners[(i+turn) % 4])


@pytest.mark.parametrize("turn", range(4))
def test_single_bed_has_one_pillow(turn):
    double = placement("bed", turn)
    single = dict(double)
    single["w" if turn % 2 else "d"] = 950
    groups = [ET.fromstring(g) for g in symbols([double, single])]
    assert [len(g.findall("rect[@rx='88']")) for g in groups] == [2, 1]


@pytest.mark.parametrize("change", [{"turn": 4}, {"w": 0}, {"x": float("nan")}, {"kind": "unknown"}])
def test_invalid_placement(change):
    with pytest.raises(ValueError):
        symbols([placement("vanity") | change])
