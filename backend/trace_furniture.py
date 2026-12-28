"""Illustrative furniture for calibrated, traced apartments. All output is in mm."""
from math import ceil

import cv2 as cv
import numpy as np


_SIZES = {
    "bed": [(2060, 1640), (2020, 1420), (2000, 1180), (1940, 960)],
    "wardrobe": [(530, 1650), (510, 1250), (500, 960), (500, 800)],
    "lounge": [(3000, 2050), (2750, 1920), (2540, 1770)],
    "dining": [(1800, 1660), (1640, 1480), (1540, 1400)],
    "kitchenette": [(1850, 550), (1640, 530), (1400, 510)],
    "toilet": [(720, 430), (660, 400)],
    "vanity": [(700, 460), (600, 430), (530, 420)],
}


def _rect(mask, step, x, z, w, d, value=1):
    mask[max(0, int(z // step)):max(0, ceil((z + d) / step)),
         max(0, int(x // step)):max(0, ceil((x + w) / step))] = value


def _swing(mask, step, door):
    """Keep the whole swing box and a landing on the other side free."""
    x, z, width = door["x"], door["y"], door["width"]
    if door["axis"] == "x":
        _rect(mask, step, x - width / 2 - 60, z - (width + 100 if door["sy"] < 0 else 530),
              width + 120, width + 630)
    else:
        _rect(mask, step, x - (width + 100 if door["sx"] < 0 else 530), z - width / 2 - 60,
              width + 630, width + 120)


def _rooms(plan, scene, step):
    shape = ceil(plan["depth"] / step) + 2, ceil(plan["width"] / step) + 2
    floor = np.zeros(shape, np.uint8)
    ring = np.array(scene["floor"]).reshape(-1, 2)
    if len(ring) >= 3:
        cv.fillPoly(floor, [np.rint(ring / step).astype(np.int32)], 1)
    floor = cv.erode(floor, np.ones((3, 3), np.uint8), borderValue=0)
    glass, detail, original, current = (np.zeros_like(floor) for _ in range(4))
    for rect in scene["walls"]:
        _rect(floor, step, **rect, value=0)
    for rect in scene["windows"]:
        _rect(glass, step, **rect)
    floor[glass > 0] = 0
    scale = plan["trace"]["mmPerPixel"]
    bowls = []
    for poly in plan["trace"]["paths"]["detail"]:
        paths = [np.rint(np.array(r).reshape(-1, 2) * scale / step).astype(np.int32) for r in poly]
        cv.fillPoly(detail, paths, 1)
        for ring, grid in zip(poly, paths):
            if not 9 <= len(grid) <= 128:
                continue
            contour = np.array(ring, np.int32).reshape(-1, 2)
            _, _, w, h = cv.boundingRect(contour)
            if min(w, h) * scale >= 240 and max(w, h) * scale <= 510:
                if 4 * np.pi * cv.contourArea(contour) > .85 * cv.arcLength(contour, True) ** 2:
                    bowls.append(grid)
    landings = []
    for door, symbol in zip(plan["doors"], plan["trace"]["doors"], strict=True):
        axis = door["axis"]
        width, thick = door["width"], door["thick"]
        start = door[axis] - width / 2 - door["left"]
        length = width + door["left"] + door["right"]
        # Close every opening for room segmentation, including missing jambs.
        if axis == "x":
            _rect(floor, step, start - 25, door["y"] - thick / 2, length + 50, thick, 0)
        else:
            _rect(floor, step, door["x"] - thick / 2, start - 25, thick, length + 50, 0)
        baseline = dict(door, width=symbol["r"] * scale)
        baseline[axis] = (symbol[axis] + symbol["r"] * symbol["s" + axis] / 2) * scale
        _swing(original, step, baseline)
        _swing(current, step, door)
        for side in (-1, 1):
            offset = side * (thick / 2 + 190)
            x = baseline["x"] + (offset if axis == "y" else 0)
            y = baseline["y"] + (offset if axis == "x" else 0)
            landings.append((int(x // step), int(y // step)))

    _, ids, stats, centers = cv.connectedComponentsWithStats(floor, connectivity=4)
    served = {ids[y, x] for x, y in landings if 0 <= y < shape[0] and 0 <= x < shape[1]}
    rooms = []
    counts = np.bincount(ids[detail > 0], minlength=len(stats))
    # Limit work on cluttered multi-unit drawings, even with thousands of islands.
    largest = sorted(range(1, len(stats)), key=lambda i: -stats[i, 4])[:12]
    for i in sorted(largest):
        x, y, w, h, area = stats[i].tolist()
        sqm = area * step ** 2 / 1e6
        if sqm < 1.45 or min(w, h) * step < 1000:
            continue
        density = counts[i] / area
        rooms.append((i, sqm, min(w, h) * step, density, i in served))
    for bowl in bowls:
        cv.fillPoly(detail, [bowl], 16)
    return ids, rooms, centers, glass, detail, original, current


def _program(rooms):
    """Infer likely uses from enclosed area, doorway access and fixture strokes."""
    if not rooms:
        return []
    main = max(rooms, key=lambda room: room[1])
    program = []
    service = []
    for i, area, narrow, density, served in rooms:
        if i == main[0]:
            continue
        if served and area >= 5 and narrow >= 1940:
            program.append((i, ["bed", "wardrobe"]))
        elif area <= 6.5 and density >= .045 and (served or density >= .11):
            service.append((area, i, served))
    service.sort()
    if service:
        area, i, served = service[0]
        if served and (area < 3.5 or len(service) > 1):
            program.append((i, ["toilet", "vanity"]))
            service.pop(0)
        if service:
            program.append((service[-1][1], ["kitchenette"]))
    if main[1] >= 7:
        program.append((main[0], ["lounge", "dining"]))
    return program


def _sum(table, w, h):
    return table[h:, w:] - table[:-h, w:] - table[h:, :-w] + table[:-h, :-w]


def _fit(kind, room, step, blocked, distances, glass, details, kitchen):
    free = cv.integral((room & (blocked == 0)).astype(np.uint8))
    rows, cols = room.shape
    best = None
    sizes = _SIZES[kind]
    if kind == "bed":
        sqm = room.sum() * step**2 / 1e6
        sizes = sizes[2 if sqm < 6.5 else 1 if sqm < 7.8 else 0:]
    for width, depth in sizes:
        for turn in range(4):
            w, h = (width, depth) if turn % 2 == 0 else (depth, width)
            a, b = ceil(w / step), ceil(h / step)
            if a >= cols or b >= rows:
                continue
            y, x = np.nonzero(_sum(free, a, b) == a * b)
            if not x.size:
                continue
            u, v = x + a // 2, y + b // 2
            score = distances[v, u] * .018
            if kind == "dining":
                # Reward a continuous aisle alongside the table in a narrow room.
                gap = ceil(690 / step)
                if a + gap <= cols and b + gap <= rows:
                    for dx, dy in ((gap, 0), (0, gap)):
                        side = _sum(free, a + dx, b + dy)
                        for sign in (0, 1):
                            vx, vy = x - dx * sign, y - dy * sign
                            valid = (vx >= 0) & (vy >= 0) & (vx < side.shape[1]) & (vy < side.shape[0])
                            score[valid] += (side[vy[valid], vx[valid]] == (a + dx) * (b + dy)) * 1.4
                if kitchen is not None:
                    score -= np.hypot(u - kitchen[0], v - kitchen[1]) * .012
                # Prefer a bright side of the room when it leaves an aisle open.
                score += (glass[y, u] | glass[y + b - 1, u] | glass[v, x] | glass[v, x + a - 1]) * 1.3
            else:
                # West, north, east, south in a top-down view.
                face = (turn + int(kind in ("kitchenette", "vanity"))) % 4
                horizontal = face % 2 == 1
                indices = np.linspace(.1, .9, 5)[:, None]
                if horizontal:
                    px, py = x + (indices * a).astype(int), y + (b - 1 if face == 3 else 0)
                else:
                    px, py = x + (a - 1 if face == 2 else 0), y + (indices * b).astype(int)
                edge = distances[py, px]
                contact = (edge <= 1.5).mean(axis=0)
                glazed = glass[py, px].mean(axis=0)
                score += contact * 4 - glazed * 5
                if kind == "bed" and sqm < 6.5:
                    side = (np.minimum(distances[v, x], distances[v, x + a - 1]) if horizontal
                            else np.minimum(distances[y, u], distances[y + b - 1, u]))
                    score -= side * .12
                if kind == "wardrobe":
                    score[(contact < .8) | (glazed > .2)] = -np.inf
                if kind in ("toilet", "vanity", "kitchenette"):
                    score += _sum(details, a, b)[y, x] / (a * b) * 5
                if kind == "lounge" and kitchen is not None:
                    score += np.hypot(u - kitchen[0], v - kitchen[1]) * .025
            i = score.argmax()
            if not np.isfinite(score[i]):
                continue
            if best is None or score[i] > best[0]:
                best = score[i], dict(kind=kind, x=int(x[i]) * step, z=int(y[i]) * step,
                                      w=w, d=h, turn=turn, scale=1, table=0)
        if best is not None:
            return best[1]
    return None


def _corner_counter(item, trace, room, step):
    """Fit an L only when separate fixture symbols support both runs.

    Work with the long run vertical. The sink needs a nested outline on the
    return wall, while the long counter must already contain a detailed hob.
    """
    vertical = item["turn"] % 2
    free = room if vertical else room.T
    x, y, w, h = (item[k] for k in (("x","z","w","d") if vertical else ("z","x","d","w")))
    scale = trace["mmPerPixel"]
    sinks, hob = [], False
    for polygon in trace["paths"]["detail"]:
        if len(polygon) < 4:
            continue
        a, b = polygon[0][::2], polygon[0][1::2]
        if not vertical:
            a, b = b, a
        u, v = (min(a)+max(a))*scale/2, (min(b)+max(b))*scale/2
        width, depth = (max(a)-min(a))*scale, (max(b)-min(b))*scale
        if x <= u <= x+w and y <= v <= y+h and 270 <= width <= 600 and 530 <= depth <= 940:
            hob = True
        elif 440 <= width <= 800 and 320 <= depth <= 600 and width > depth:
            sinks.append((u, v))
    if not hob:
        return [item]
    x0, x1 = x // step, ceil((x+w)/step)
    y0, y1 = y // step, ceil((y+h)/step)
    thick = x1 - x0
    for u, v in sinks:
        top = v < y+h/2
        if abs(v - (y if top else y+h)) > 480:
            continue
        # Grid-align the joint to avoid a visible slit between the two tops.
        for length in range(1040 // step, ceil(760 / step)-1, -1):
            a = x0-length if u < x else x1
            if a < 0 or a+length > free.shape[1] or abs((a+length/2)*step-u) > 150:
                continue
            for offset in (0, 1, -1, 2, -2):
                b = round(v / step - thick/2) + offset
                if b < 0 or b+thick > free.shape[0] or b >= y1 or b+thick <= y0:
                    continue
                start, end = min(y0,b), max(y1,b+thick)
                if not free[b:b+thick,a:a+length].all() or not free[start:end,x0:x1].all():
                    continue
                def bounds(i, j, cols, rows):
                    values = (i,j,cols,rows) if vertical else (j,i,rows,cols)
                    return dict(zip(("x","z","w","d"), (n*step for n in values)))
                turn = (0 if top else 2) if vertical else (3 if top else 1)
                return [
                    dict(item, kind="cooktop", **bounds(x0,start,thick,end-start)),
                    dict(item, kind="sink", turn=turn, **bounds(a,b,length,thick)),
                ]
    return [item]


def placements(plan: dict, scene: dict) -> list[dict]:
    """Propose furniture without changing source paths, walls or the floor."""
    step = max(40, ceil(max(plan["width"], plan["depth"]) / 420))
    ids, rooms, centers, glazing, detail, original, current = _rooms(plan, scene, step)
    program = _program(rooms)
    kitchen = next((centers[i] for i, kinds in program if "kitchenette" in kinds), None)
    glass = cv.dilate(glazing, np.ones((11, 11), np.uint8))
    details = cv.integral(detail)
    blocked = original.copy()
    result, retry = [], []

    def reserve(mask, item):
        gap = {"bed": 480, "lounge": 320, "toilet": 80}.get(item["kind"], 85)
        _rect(mask, step, item["x"] - gap, item["z"] - gap,
              item["w"] + gap * 2, item["d"] + gap * 2)

    def fit(i, kinds, occupied):
        room = ids == i
        distances = cv.distanceTransform(room.astype(np.uint8), cv.DIST_L2, 3)
        for kind in kinds:
            item = _fit(kind, room, step, occupied, distances, glass, details, kitchen)
            if not item:
                continue
            item["room"] = f"R{i:02d}"
            reserve(occupied, item)
            yield item

    # Solve once for the original doors. Repack only pieces touched by an edit.
    for i, kinds in program:
        for item in fit(i, kinds, blocked):
            x, z = item["x"] // step, item["z"] // step
            if current[z:z + ceil(item["d"] / step), x:x + ceil(item["w"] / step)].any():
                retry.append((i, item["kind"]))
            else:
                result.append(item)
    if retry:
        occupied = current.copy()
        for item in result:
            reserve(occupied, item)
        for i, kind in retry:
            result.extend(fit(i, [kind], occupied))
    for index, item in enumerate(result):
        if item["kind"] == "kitchenette":
            room = ids == int(item["room"][1:])
            free = room & (current == 0)
            for other in result:
                if other is not item:
                    _rect(free, step, other["x"], other["z"], other["w"], other["d"], 0)
            result[index:index+1] = _corner_counter(item, plan["trace"], free, step)
            break
    return result
