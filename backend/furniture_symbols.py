"""Top-down SVG furniture for the calibrated plan. All local dimensions are mm."""
from __future__ import annotations

import math


CHALK = "#fcfcf9"
OAK = "#eee1ce"
LINEN = "#f5efe5"
SAGE = "#dbe9e3"
MIST = "#e8f1ef"
TEAL = "#72928d"


def _rect(x, y, w, h, r, color):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{color}"/>'


def _circle(x, y, r, color):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{color}"/>'


def _line(d, color=TEAL, weight=10):
    return f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{weight}"/>'


def _bed(single):
    pillows = [(310, 1020)] if single else [(116, 660), (864, 660)]
    return (
        _rect(12, 12, 2036, 1616, 70, CHALK)
        + _rect(12, 12, 140, 1616, 45, OAK)
        + "".join(_rect(221, y, 398, h, 88, CHALK) for y, h in pillows)
        + _rect(710, 12, 1338, 1616, 65, LINEN)
        + _line("M790 20V1620")
        + _rect(1615, 12, 315, 1616, 16, SAGE)
        + _line("M1650 28V1612 M1895 28V1612", CHALK, 18)
    )


def _wardrobe():
    return (
        _rect(12, 12, 506, 1626, 22, OAK)
        + _line("M455 14V1636 M14 550H518 M14 1100H518")
        + "".join(
            _line(f"M50 {y+48}L412 {y+275}L50 {y+502}", "#bcae98")
            + _line(f"M483 {y+214}v122", TEAL, 18)
            for y in (0, 550, 1100)
        )
    )


def _tv():
    return (
        _rect(10, 10, 290, 1480, 20, OAK)
        + _rect(89, 502, 150, 496, 16, MIST)
        + _rect(122, 225, 79, 1050, 14, TEAL)
    )


def _rug():
    return (
        _rect(10, 10, 2140, 1780, 45, LINEN)
        + _line("M50 25V1775 M82 25V1775", "#c7b89f")
        + _line("M2080 25V1775 M2112 25V1775", "#c7b89f")
    )


def _sofa():
    return (
        _rect(10, 12, 810, 2026, 80, SAGE)
        + "".join(_rect(38, y, 581, 574, 65, MIST) for y in (150, 738, 1326))
        + _rect(648, 150, 133, 1750, 58, SAGE)
        + _line("M13 144H806 M13 1906H806")
    )


def _coffee():
    return (
        _rect(10, 10, 575, 1070, 54, OAK)
        + _circle(290, 305, 138, CHALK)
        + _circle(290, 305, 95, LINEN)
        + _rect(180, 625, 223, 270, 15, CHALK)
        + _line("M227 625V895")
    )


def _dining():
    chairs = []
    for cx in (513, 1287):
        for y in (12, 1188):
            chairs.append(_rect(cx-244, y, 488, 460, 74, MIST))
            chairs.append(_rect(cx-244, 12 if y == 12 else 1570, 488, 78, 38, SAGE))
    return (
        "".join(chairs)
        + _rect(12, 425, 1776, 810, 85, OAK)
        + "".join(_circle(x, y, 121, CHALK) for x in (513, 1287) for y in (637, 1023))
        + _circle(900, 830, 88, SAGE)
    )


def _kitchenette():
    return (
        _rect(12, 12, 1826, 526, 22, LINEN)
        + _line("M16 490H1834 M660 490V538 M1130 490V538")
        + _rect(79, 83, 524, 360, 60, MIST)
        + _circle(340, 282, 28, CHALK)
        + _rect(314, 42, 52, 158, 22, CHALK)
        + _line("M673 121V409 M738 121V409 M803 121V409 M868 121V409")
        + _rect(1102, 75, 654, 366, 35, SAGE)
        + "".join(_circle(x, 258, 123, CHALK) + _circle(x, 258, 77, MIST) for x in (1276, 1572))
    )


def _toilet():
    return (
        '<path d="M162 28H481C787 28 787 402 481 402H162Z" fill="#fcfcf9"/>'
        + '<ellipse cx="454" cy="215" rx="180" ry="122" fill="#e8f1ef"/>'
        + _rect(12, 12, 165, 406, 32, CHALK)
        + _circle(92, 215, 26, SAGE)
    )


def _sink():
    return (
        _rect(10, 10, 1020, 530, 18, LINEN)
        + _rect(230, 80, 580, 396, 45, CHALK)
        + _rect(259, 108, 522, 340, 32, MIST)
        + _circle(520, 302, 24, CHALK)
        + _rect(495, 38, 50, 167, 17, CHALK)
    )


def _cooktop():
    return (
        _rect(10, 10, 1830, 530, 18, LINEN)
        + _line("M12 497H1838 M615 497V539 M1235 497V539")
        + _rect(586, 79, 678, 376, 34, SAGE)
        + "".join(_circle(x, 267, 125, CHALK) + _circle(x, 267, 77, MIST) for x in (758, 1092))
    )


def _vanity():
    return (
        _rect(12, 12, 676, 436, 25, OAK)
        + _rect(65, 60, 570, 340, 80, CHALK)
        + _rect(106, 100, 488, 260, 61, MIST)
        + _circle(350, 248, 24, CHALK)
        + _rect(326, 35, 48, 143, 22, CHALK)
    )


_SYMBOLS = {
    "bed": (2060, 1640, _bed(False)),
    "wardrobe": (530, 1650, _wardrobe()),
    "tv": (310, 1500, _tv()),
    "rug": (2160, 1800, _rug()),
    "sofa": (830, 2050, _sofa()),
    "coffee": (595, 1090, _coffee()),
    "dining": (1800, 1660, _dining()),
    "kitchenette": (1850, 550, _kitchenette()),
    "cooktop": (1850, 550, _cooktop()),
    "sink": (1040, 550, _sink()),
    "toilet": (720, 430, _toilet()),
    "vanity": (700, 460, _vanity()),
}


def symbols(items: list[dict]) -> list[str]:
    """Fit each local footprint into its already rotated world bounding box."""
    groups = []
    for i, item in enumerate(items):
        kind, turn = item["kind"], item["turn"]
        x, z, w, d = (float(item[k]) for k in ("x", "z", "w", "d"))
        if (kind not in _SYMBOLS or type(turn) is not int or not 0 <= turn < 4
                or not all(map(math.isfinite, (x, z, w, d))) or min(w, d) <= 0):
            raise ValueError("家具类型、朝向或尺寸无效。")
        u, v, body = _SYMBOLS[kind]
        if kind == "bed" and (w / d if turn % 2 else d / w) < .63:
            body = _bed(True)
        # Clockwise quarter turns in SVG's downward-positive Y axis.
        matrix = (
            (w/u, 0, 0, d/v, x, z),
            (0, d/u, -w/v, 0, x+w, z),
            (-w/u, 0, 0, -d/v, x+w, z+d),
            (0, -d/u, w/v, 0, x, z+d),
        )[turn]
        transform = " ".join(f"{n:.12g}" for n in matrix)
        groups.append(
            f'<g data-id="fit-{i}" data-layer="furniture" pointer-events="none" '
            f'transform="matrix({transform})" stroke="{TEAL}" stroke-width="14" '
            f'stroke-linejoin="round" stroke-linecap="round">{body}</g>'
        )
    return groups
