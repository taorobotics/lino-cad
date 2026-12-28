"""Derive a structural preview in the original trace's pixel coordinates."""
import cv2 as cv
import numpy as np


def _mask(shape, polygons):
    out = np.zeros(shape, np.uint8)
    for polygon in polygons:
        rings = [np.array(ring, np.int32).reshape(-1, 2) for ring in polygon]
        cv.fillPoly(out, rings, 255)
    return out


def _morph(image, mode, width, height):
    return cv.morphologyEx(image, mode, np.ones((height, width), np.uint8))


def _open(image, width, height):
    return _morph(image, cv.MORPH_OPEN, width, height)


def _close(image, width, height):
    return _morph(image, cv.MORPH_CLOSE, width, height)


def _floor(ink, doors):
    # Bridge tiny scan gaps, then keep the outside edge of the main building.
    ink = ink.copy()
    for door in doors:
        # An exterior opening with no drawn threshold lets the outside flood
        # into the rooms. Close the gap only while computing the floor.
        x, y, r = door["x"], door["y"], door["r"]
        dx, dy = (door["sx"], 0) if door["axis"] == "x" else (0, door["sy"])
        cv.line(ink, (round(x - dx * 12), round(y - dy * 12)),
                (round(x + dx * (r + 12)), round(y + dy * (r + 12))), 255, 5)
    cc, _ = cv.findContours(_close(ink, 15, 15), cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
    if not cc:
        raise ValueError("未找到房屋外轮廓。")
    footprint = np.zeros_like(ink)
    cv.drawContours(footprint, [max(cc, key=cv.contourArea)], 0, 255, cv.FILLED)
    footprint = _open(footprint, 39, 39)
    contours, _ = cv.findContours(footprint, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
    if not contours:
        raise ValueError("外轮廓不闭合，请重新框选完整户型。")
    points = cv.approxPolyDP(max(contours, key=cv.contourArea), 16, True).reshape(-1, 2)
    for idx, p in enumerate(points):
        q = points[(idx + 1) % len(points)]
        axis = int(abs(q[0] - p[0]) > abs(q[1] - p[1]))
        if abs(p[axis] - q[axis]) <= 20:
            p[axis] = q[axis] = round((int(p[axis]) + int(q[axis])) / 2)
    footprint.fill(0)
    cv.fillPoly(footprint, [points], 255)
    return points.ravel().tolist(), footprint


def _strips(ink):
    # Paired parallel strokes become a single wall. Keep only long aligned runs.
    rails = _open(_close(ink, 9, 1), 47, 1)
    solid = _open(_close(rails, 1, 35), 1, 11)
    return _open(cv.subtract(solid, _open(solid, 1, 61)), 39, 1)


def _both_axes(image):
    # Padding prevents closing from growing exterior walls out to the crop edge.
    padded = cv.copyMakeBorder(image, 40, 40, 40, 40, cv.BORDER_CONSTANT)
    return (_strips(padded) | _strips(padded.T).T)[40:-40, 40:-40]


def _glazing(mask):
    """Separate the two arms of corner glazing and straighten small scan steps."""
    horizontal = np.zeros_like(mask)
    vertical = np.zeros_like(mask)
    for frame, out in ((mask, horizontal), (mask.T, vertical.T)):
        spans = _open(frame, 45, 1)
        contours, _ = cv.findContours(spans, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
        for contour in contours:
            x, y, length, depth = cv.boundingRect(contour)
            if 9 <= depth <= 58 and length >= depth * 1.4:
                out[y:y + depth, x:x + length] = 255
    return horizontal, vertical & ~horizontal


def _runs(doors, raw, walls, windows):
    runs = []
    for d in doors:
        axis = d["axis"]
        other = "y" if axis == "x" else "x"
        pos, hinge, radius = d[axis], d[other], d["r"]
        if radius < 3:
            raise ValueError("门扇线过短，无法判断墙体厚度。")
        left, right = sorted((pos, pos + radius * d["s" + axis]))
        base, frame, glass = (raw, walls, windows) if axis == "x" else (raw.T, walls.T, windows.T)
        h, w = base.shape
        # The two parallel sill edges locate the closed door's wall center.
        lo, hi = max(0, round(hinge - radius * .34)), min(h, round(hinge + radius * .34))
        a, b = round(left + radius * .18), round(right - radius * .18)
        lines = np.flatnonzero(base[lo:hi, a:b].mean(axis=1) > 130) + lo
        if not len(lines):
            # No visible sill. Use only a strip supported at both jambs.
            a, b = int(left), int(np.ceil(right))
            jamb = max(8, round(radius * .3))
            before = frame[lo:hi, max(0, a - jamb):a]
            after = frame[lo:hi, b:b + jamb]
            if before.size and after.size:
                lines = np.flatnonzero((before.mean(axis=1) > 130) & (after.mean(axis=1) > 130)) + lo
        if len(lines) and 8 <= lines[-1] - lines[0] <= 46:
            top, bottom = int(lines[0]), int(lines[-1]) + 1
        else:
            center = hinge - d["s" + other] * radius * .06
            top, bottom = round(center - radius * .105), round(center + radius * .105)
        top, bottom = max(0, top), min(h, bottom)
        if bottom <= top:
            raise ValueError("无法识别门洞两侧的墙体。")
        cross, thick = (top + bottom) / 2, bottom - top
        active = frame[top:bottom].mean(axis=0) > 120
        stop = glass[top:bottom].max(axis=0) > 0
        for p, q in ((top - 25, top - 6), (bottom + 6, bottom + 25)):
            band = frame[max(0, p):max(0, q)]
            if len(band):
                stop |= band.mean(axis=0) > 120
        for adjacent in doors:
            if adjacent is d or adjacent["axis"] != axis or abs(adjacent[other] - cross) > thick:
                continue
            u, v = sorted((adjacent[axis], adjacent[axis] + adjacent["r"] * adjacent["s" + axis]))
            stop[max(0, int(np.floor(u))):int(np.ceil(v))] = True

        def extend(start, direction):
            result = start
            i = int(np.ceil(start)) if direction == 1 else int(np.floor(start)) - 1
            while 0 <= i < w and abs(i - result) <= max(thick + 4, .28 * radius):
                if stop[i]:
                    return i + int(direction < 0)
                if active[i]:
                    result = i + int(direction > 0)
                i += direction
            return result

        start, end = extend(left, -1), extend(right, 1)
        runs.append(dict(start=start, end=end, cross=cross, thick=thick))
    # If two openings share one straight wall, reserve half the pier for each.
    for i, (door, r) in enumerate(zip(doors, runs)):
        for other, s in zip(doors[:i], runs[:i]):
            axis = door["axis"]
            if axis != other["axis"] or abs(r["cross"] - s["cross"]) >= (r["thick"] + s["thick"]) / 2:
                continue
            if min(r["end"], s["end"]) <= max(r["start"], s["start"]):
                continue
            (first, before), (last, after) = sorted(((door, r), (other, s)), key=lambda pair: pair[0][axis])
            a = first[axis] + max(0, first["r"] * first["s" + axis])
            b = last[axis] + min(0, last["r"] * last["s" + axis])
            if a <= b:
                before["end"] = after["start"] = (a + b) / 2
    return runs


def _boxes(mask):
    # Coalesce adjoining horizontal runs, avoiding a separate mesh per pixel.
    edges = np.diff(np.pad((mask != 0).astype(np.int8), ((0, 0), (1, 1))))
    rows, xs = np.nonzero(edges)
    pieces = []
    last = {}
    for z, x, end in zip(rows[::2].tolist(), xs[::2].tolist(), xs[1::2].tolist()):
        box = last.get((x, end))
        if box is not None and box["z"] + box["d"] == z:
            box["d"] += 1
        else:
            box = last[x, end] = dict(x=x, z=z, w=end - x, d=1)
            pieces.append(box)
    return pieces


def structure(drawing: dict) -> dict:
    """Return a footprint, stationary walls/windows and one editable run per door."""
    shape = drawing["height"], drawing["width"]
    layers = {layer: _mask(shape, group) for layer, group in drawing["paths"].items()}
    doors = drawing["doors"]
    base = layers["wall"] | layers["window"] | layers["door"]
    ink = base | layers["detail"]
    lines = _close(ink, 7, 7)
    base |= _open(lines, 181, 1) | _open(lines, 1, 181)
    floor, inside = _floor(base, doors)
    walls = _both_axes(base) | _open(layers["wall"], 19, 19)
    # Thin solid partitions often end up on the detail layer next to plumbing.
    walls |= _open(layers["detail"], 101, 11) | _open(layers["detail"], 11, 101)
    rim = cv.subtract(inside, cv.erode(inside, np.ones((111, 111), np.uint8),
                                      borderType=cv.BORDER_CONSTANT, borderValue=0))
    horizontal, vertical = _glazing(_both_axes(layers["window"]) & rim)
    windows = horizontal | vertical
    walls = _close(walls, 19, 19) & inside
    walls &= ~windows
    runs = _runs(doors, ink, walls, windows)
    dynamic = np.zeros(shape, np.uint8)
    for door, run in zip(doors, runs):
        start, end = int(np.floor(run["start"])), int(np.ceil(run["end"]))
        c, half = run["cross"], run["thick"] / 2
        top, bottom = round(c - half), round(c + half)
        view = dynamic if door["axis"] == "x" else dynamic.T
        view[top:bottom, start:end] = 255
        # Carry the perpendicular partition to the jamb where symbol removal
        # has taken a narrow notch out of the original T junction.
        panel = walls if door["axis"] == "x" else walls.T
        for a, b in ((max(0, start - 42), start), (end, min(panel.shape[1], end + 42))):
            if b <= a:
                continue
            for low, high in ((max(0, top - 25), top), (bottom, bottom + 25)):
                outside = panel[low:high, a:b]
                if len(outside):
                    cols = outside.mean(axis=0) > 120
                    panel[top:bottom, a:b][:, cols] = 255
    walls = _close(walls | dynamic, 15, 15) & ~dynamic & ~windows & inside
    panes = _boxes(horizontal & ~dynamic) + _boxes(vertical & ~dynamic)
    return dict(floor=floor, walls=_boxes(walls), windows=panes, runs=runs)
