"""Locate orthogonal hinged doors in a single, normalized linework mask."""
from itertools import product

import cv2
import numpy as np


def _seeds(mask):
    """Look for isolated quarter-arcs at coarse scale, before testing leaves."""
    step, pad = 4, 12
    ink = cv2.resize(mask, None, fx=1 / step, fy=1 / step, interpolation=cv2.INTER_AREA)
    ink = np.minimum(ink.astype(np.float32) / 105, 1)
    ink = cv2.copyMakeBorder(ink, pad, pad, pad, pad, cv2.BORDER_CONSTANT)
    peaks = []
    # At 1400 px per plan, test approximate leaf lengths 36 to 204 px.
    for r in range(9, 53, 2):
        size = int(r * 1.2) + 1
        if size > min(ink.shape):
            break
        y, x = np.mgrid[:size, :size]
        radius = np.hypot(y, x)
        interior = (x > r * .16) & (y > r * .16)
        ring = np.exp(-.5 * ((radius - r) / .65) ** 2) * interior
        empty = (np.abs(np.abs(radius - r) - max(2, r * .11)) < 1) & interior
        template = (ring / ring.sum() - .85 * empty / empty.sum()).astype(np.float32)
        for sx, sy in product((-1, 1), repeat=2):
            score = cv2.matchTemplate(ink, template[::sy, ::sx].copy(), cv2.TM_CCORR)
            maxima = cv2.dilate(score, np.ones((7, 7), np.uint8))
            iy, ix = np.where((score == maxima) & (score > .19))
            for j in np.argsort(score[iy, ix])[-12:]:
                x0 = ix[j] + (size - 1 if sx < 0 else 0) - pad
                y0 = iy[j] + (size - 1 if sy < 0 else 0) - pad
                peaks.append((float(score[iy[j], ix[j]]),
                              x0 * step + 1.5, y0 * step + 1.5, r * step, sx, sy))
    kept = []
    for _, x, y, r, sx, sy in sorted(peaks, reverse=True):
        # Different radii can explain the same short arc. Keep a few alternatives.
        u, v = x + sx * r * .707, y + sy * r * .707
        if any(abs(u - a) + abs(v - b) < 10 and abs(r - c) < .16 * r for a, b, c in kept):
            continue
        kept.append((u, v, r))
        yield x, y, r, sx, sy
        if len(kept) >= 64:
            break


def _sample(mask, x, y):
    height, width = mask.shape
    ix = np.rint(x).astype(np.int32).clip(0, width - 1)
    iy = np.rint(y).astype(np.int32).clip(0, height - 1)
    return mask[iy, ix]


def _leaves(mask, x, y, r, sy):
    """Find a straight, vertical leaf, grouping both strokes of a double line."""
    cols = np.arange(round(x - r * .18), round(x + r * .18) + 1)
    rows = y + sy * r * np.linspace(.16, .85, 35)
    coverage = _sample(mask, cols[:, None], rows).mean(axis=1)
    active = np.flatnonzero(coverage >= .78)
    if not active.size:
        return
    for group in np.split(active, 1 + np.flatnonzero(np.diff(active) > max(3, r * .067))):
        if group[-1] - group[0] > max(6, r * .13):
            continue
        center = (cols[group[0]] + cols[group[-1]]) / 2
        tip = _sample(mask, cols[group, None], y + sy * r * np.linspace(1.12, 1.23, 8))
        double = float(np.diff(group).max(initial=0) > 1)
        quality = coverage[group].mean() - .23 * tip.mean() + .16 * double
        yield center, quality


_THETA = np.radians(np.linspace(7, 83, 45))
_COS = np.cos(_THETA)
_SIN = np.sin(_THETA)


def _fit(ink, smooth, nearby, x, y, r, sx, sy):
    """Fix the leaf, then fit the hinge along its line and the sweep radius."""
    for cx, quality in _leaves(ink, x, y, r, sy):
        # A coarse seed gives a reliable arc midpoint even when radius varies.
        cy = np.arange(round(y - r * .18), round(y + r * .18) + 1)[:, None]
        radius = r + ((x - cx) * sx + (y - cy) * sy) * .707
        rr = np.rint(radius) + np.arange(-4, 5)
        ax = cx + sx * rr[..., None] * _COS
        ay = cy[..., None] + sy * rr[..., None] * _SIN
        score = _sample(smooth, ax, ay).mean(axis=-1)
        i, j = np.unravel_index(score.argmax(), score.shape)
        radius = rr[i, j]
        center_y = cy[i, 0]
        u, v = ax[i, j], ay[i, j]
        trace = _sample(nearby, u, v)
        if trace.mean() < .84 or trace[:10].mean() < .6 or trace[-10:].mean() < .6:
            continue
        # A diameter through a round fixture can look like a leaf. A sweep
        # stops at the leaf instead of continuing on its opposite side.
        mirrored = _sample(nearby, 2 * cx - u, v)
        if mirrored.mean() > .65:
            continue
        # A corner, hatch or thick piece of wall is not a swing arc.
        offset = max(5, radius * .09)
        side = _sample(ink, u + sx * _COS * offset, v + sy * _SIN * offset)
        inside = _sample(ink, u - sx * _COS * offset, v - sy * _SIN * offset)
        if max(inside.mean(), side.mean()) > .24:
            continue
        strength = .45 * trace.mean() + .23 * score[i, j] + .32 * quality / 1.16
        yield cx, center_y, radius, strength


def detect_doors(mask: np.ndarray) -> list[dict]:
    """Return hinge, sweep radius, signed quadrant and closed opening axis."""
    if min(mask.shape) < 32 or not mask.any():
        return []
    ink = (mask > 0).astype(np.float32)
    smooth = cv2.GaussianBlur(ink, (7, 7), 1.4)
    nearby = cv2.dilate(ink, cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3)))
    matches = []
    for x, y, r, sx, sy in _seeds(mask):
        for axis in ("x", "y"):
            args = (ink, smooth, nearby, x, y, r, sx, sy) if axis == "x" else (
                ink.T, smooth.T, nearby.T, y, x, r, sy, sx)
            for a, b, radius, score in _fit(*args):
                cx, cy = (a, b) if axis == "x" else (b, a)
                if 0 <= cx < mask.shape[1] and 0 <= cy < mask.shape[0]:
                    matches.append(dict(x=float(cx), y=float(cy), r=float(radius),
                                        sx=sx, sy=sy, axis=axis, score=round(float(score), 4)))
    doors = []
    for d in sorted(matches, key=lambda m: -m["score"]):
        if any(abs(d["x"] - m["x"]) + abs(d["y"] - m["y"]) < .55 * d["r"] for m in doors):
            continue
        doors.append(d)
    return sorted(doors, key=lambda d: (d["y"], d["x"]))
