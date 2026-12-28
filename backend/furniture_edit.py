"""Stable furniture identities, editable poses, and floor/door clearance checks."""
from collections import Counter
from math import ceil, floor

import cv2 as cv
import numpy as np

from . import trace_furniture as auto


_NAMES = {
    "bed": "床", "wardrobe": "衣柜", "dining": "餐桌", "kitchenette": "橱柜",
    "sink": "水槽", "cooktop": "灶台", "toilet": "马桶", "vanity": "洗手台",
    "rug": "地毯", "tv": "电视柜", "sofa": "沙发", "coffee": "茶几",
}
_LOUNGE = {
    "rug": (830, 125, 2160, 1800),
    "tv": (0, 275, 310, 1500),
    "sofa": (2170, 0, 830, 2050),
    "coffee": (1140, 485, 595, 1090),
}
_POSE = {"x", "z", "turn", "w", "d"}


def _parts(items):
    for item in items:
        if item["kind"] != "lounge":
            yield item
            continue
        turn = item["turn"]
        for kind, (u, v, w, d) in _LOUNGE.items():
            # Rotate normalized coordinates before applying the fitted world size.
            u, v, w, d = u / 3000, v / 2050, w / 3000, d / 2050
            for _ in range(turn):
                u, v, w, d = 1 - v - d, u, d, w
            x, z = round(u * item["w"]), round(v * item["d"])
            yield dict(item, kind=kind, x=item["x"] + x, z=item["z"] + z,
                       w=round((u + w) * item["w"]) - x, d=round((v + d) * item["d"]) - z)


def _catalog(plan, original_doors, scene):
    # Automated door avoidance can reorder or omit items. Number against the
    # initial placement, using the component and kind to find its revised pose.
    def indexed(source):
        return {(f["room"], f["kind"]): f for f in _parts(auto.placements(source, scene))}

    now = indexed(plan)
    initial = now if plan["doors"] == original_doors else indexed(dict(plan, doors=original_doors))
    keys = list(dict.fromkeys([*initial, *now]))
    counts, serials = Counter(kind for _, kind in keys), Counter()
    for n, key in enumerate(keys, 1):
        _, kind = key
        serials[kind] += 1
        name = _NAMES[kind]
        if counts[kind] > 1:
            name += f" {serials[kind]}"
        item = dict(now.get(key) or initial[key], id=f"F{n:02d}", name=name)
        yield item, initial.get(key), key in now


def _overlap(a, b):
    return (max(a["x"], b["x"]) < min(a["x"] + a["w"], b["x"] + b["w"])
            and max(a["z"], b["z"]) < min(a["z"] + a["d"], b["z"] + b["d"]))


def _obstacles(items, target):
    return [item for item in items if item["kind"] != "rug" and item["id"] != target]


class _Space:
    def __init__(self, plan, scene):
        self.step = max(40, ceil(max(plan["width"], plan["depth"]) / 420))
        self.rooms, *_, self.swings = auto._rooms(plan, scene, self.step)

    def conflict(self, item, items):
        x, z, w, d = (item[k] for k in ("x", "z", "w", "d"))
        a, b = floor(x / self.step), floor(z / self.step)
        c, e = ceil((x + w) / self.step), ceil((z + d) / self.step)
        rows, cols = self.rooms.shape
        if not (0 <= a < c <= cols and 0 <= b < e <= rows):
            return "位置超出图纸范围。"
        if (self.rooms[b:e, a:c] != int(item["room"][1:])).any():
            return "家具需留在原房间内，请避开墙体和窗户。"
        if self.swings[b:e, a:c].any():
            return f"{item['name']}挡住了门扇开启或通行区，请先调整位置。"
        for other in _obstacles(items, item["id"]):
            if _overlap(item, other):
                return f"{item['name']}与{other['name']}重叠，请换一个位置。"
        return None

    def nearest(self, item, items):
        """Find the nearest free grid anchor in this room after a quarter turn."""
        mask = (self.rooms == int(item["room"][1:])) & (self.swings == 0)
        for other in _obstacles(items, item["id"]):
            auto._rect(mask, self.step, other["x"], other["z"], other["w"], other["d"], 0)
        w, d = ceil(item["w"] / self.step), ceil(item["d"] / self.step)
        if w <= mask.shape[1] and d <= mask.shape[0]:
            free = auto._sum(cv.integral(mask.astype(np.uint8)), w, d)
            z, x = np.nonzero(free == w * d)
            if x.size:
                x, z = x * self.step, z * self.step
                dist = np.hypot(x - item["x"], z - item["z"])
                i = dist.argmin()
                if dist[i] <= max(item["w"], item["d"]):
                    return dict(item, x=int(x[i]), z=int(z[i]))
        raise ValueError("旋转后附近没有足够空间，请先移动家具。")


def _dimensions(item):
    w, d = item["w"], item["d"]
    return (d, w) if item["turn"] % 2 else (w, d)


def restore(plan, original_doors, scene, edits):
    """Recreate trusted labels/identities and validate saved manual poses."""
    if type(edits) is not dict or len(edits) > 64:
        raise ValueError("家具修改记录无效。")
    result, applied = [], set()
    for item, base, present in _catalog(plan, original_doors, scene):
        uid = item["id"]
        if uid in edits:
            pose = edits[uid]
            if (item["kind"] == "rug" or type(pose) is not dict or pose.keys() != _POSE
                    or any(type(pose[k]) is not int for k in ("turn", "w", "d")) or not 0 <= pose["turn"] < 4
                    or any(type(pose[k]) not in (int, float) or not 0 <= pose[k] <= limit or pose[k] % .5
                           for k, limit in (("x", plan["width"]), ("z", plan["depth"])))):
                raise ValueError("家具坐标或旋转角度无效。")
            allowed = {_dimensions(item), _dimensions(base or item)}
            allowed.update(auto._SIZES.get(item["kind"], ()))
            if _dimensions(pose) not in allowed:
                raise ValueError("家具尺寸与原始工程不一致。")
            item = dict(item, **pose)
            applied.add(uid)
        elif not present:
            continue
        result.append(item)
    if applied != edits.keys():
        raise ValueError("未找到工程中记录的家具。")
    if edits:
        space = _Space(plan, scene)
        for item in result:
            if item["id"] in edits:
                problem = space.conflict(item, result)
                if problem:
                    raise ValueError(problem)
    return sorted(result, key=lambda item: item["kind"] != "rug")


def edit(plan, scene, command):
    items = plan["furniture"]
    old = next((f for f in items if f["id"] == command.get("target")), None)
    if old is None or old["kind"] == "rug":
        raise ValueError("请选择可移动的家具。")
    space = _Space(plan, scene)
    if command["op"] == "move_furniture":
        dx, dz = command.get("dx"), command.get("dz")
        if (type(dx) is not int or type(dz) is not int or not (dx or dz)
                or abs(dx) > 60000 or abs(dz) > 60000):
            raise ValueError("请输入非零的整数毫米位移。")
        new = dict(old, x=old["x"] + dx, z=old["z"] + dz)
    else:
        turns = command.get("turns")
        if type(turns) is not int or turns not in (-1, 1, 2):
            raise ValueError("支持顺时针或逆时针旋转 90°，或者旋转 180°。")
        new = dict(old, turn=(old["turn"] + turns) % 4)
        if turns % 2:
            offset = (old["w"] - old["d"]) / 2
            # Odd dimensions can put a quarter-turn anchor halfway between mm.
            new.update(w=old["d"], d=old["w"], x=old["x"] + offset, z=old["z"] - offset)
            if space.conflict(new, items):
                new = space.nearest(new, items)
    problem = space.conflict(new, items)
    if problem:
        raise ValueError(problem)
    edits = dict(plan.get("furnitureEdits", {}))
    edits[old["id"]] = {k: new[k] for k in _POSE}
    return dict(plan, furniture=[new if f is old else f for f in items], furnitureEdits=edits)
