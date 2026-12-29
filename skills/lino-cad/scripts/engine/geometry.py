"""Parametric rectangular apartments. Model coordinates are millimetres, Y down."""
from __future__ import annotations

import re
from typing import Any

from . import drawing_primitives
from .drawing_primitives import EXTERIOR, PARTITION

JAMB = 100
MIN_DOOR = 600
MAX_DOOR = 1200
_NAME = re.compile(r"[\u3400-\u9fffA-Za-z0-9][\u3400-\u9fffA-Za-z0-9 ·_-]{0,7}")


def _integer(value, field, low, high):
    if type(value) is not int or not low <= value <= high:
        raise ValueError(f"{field}应为 {low} 到 {high} 之间的整数。")
    return value


def _split(width: int, rooms: list[tuple]) -> list[int]:
    """Distribute clear wall lengths, keeping each minimum and the exact sum."""
    clear = width - PARTITION * (len(rooms) - 1)
    # Fit narrower apartments down to the minimum, wider ones proportionally.
    minimums = [r[2] for r in rooms] if clear < sum(r[3] for r in rooms) else [0] * len(rooms)
    extra = clear - sum(minimums)
    weights = [r[3] - minimum for r, minimum in zip(rooms, minimums)]
    total = sum(weights)
    sizes = [minimum + round(extra * weight / total) for minimum, weight in zip(minimums, weights)]
    sizes[-1] += clear - sum(sizes)
    return sizes


def _rows(width, bedrooms, bathrooms, study):
    # Each tuple is a room type, label, minimum bay, preferred bay.
    rooms = [("bedroom", "卧室" if bedrooms == 1 else "主卧", 2050, 3680)]
    if bedrooms >= 2:
        rooms.append(("bedroom", "次卧", 1950, 3200))
    if bedrooms >= 3:
        rooms.append(("bedroom", "次卧2", 1950, 3200))
    if study:
        rooms.append(("study", "书房", 1800, 3300))
    rooms.append(("bathroom", "卫生间", 1350, 1620))
    if bathrooms == 2:
        rooms.append(("bathroom", "卫生间2", 1350, 1620))
    rooms.append(("kitchen", "厨房", 1500, 1840))
    living = ("living", "客厅", 2450, 5250)

    def extent(row, index):
        return sum(r[index] for r in row) + PARTITION * (len(row) - 1)

    # All northern doors open into their rooms. Southern rooms, if any, are
    # reached via a shared east-west circulation strip open to the living room.
    candidates = []
    for cut in range(len(rooms), 0, -1):
        north, south = rooms[:cut], [living, *rooms[cut:]]
        minimum = max(extent(north, 2), extent(south, 2))
        penalty = max(0, extent(north, 3) - width, extent(south, 3) - width)
        candidates.append((minimum, penalty, north, south))
    feasible = [c for c in candidates if c[0] <= width]
    if not feasible:
        needed = min(c[0] for c in candidates) + 2 * EXTERIOR
        raise ValueError(f"当前分间至少需要 {needed} mm 总宽，请加宽户型或减少房间。")
    _, _, north, south = min(feasible, key=lambda c: c[1])
    return north, south


def _check_door(door: dict):
    name = door["name"]
    _integer(door["width"], f"{name}的门洞宽度（mm）", MIN_DOOR, door["maxWidth"])
    for side, field in (("左", "left"), ("右", "right")):
        distance = door[field]
        if type(distance) is not int:
            raise ValueError(f"请使用整数毫米设置{name}位置。")
        if distance < 0:
            raise ValueError(f"{name}超出{side}侧墙端 {-distance} mm，未修改图纸。")
        if distance < JAMB:
            raise ValueError(f"{name}距{side}侧墙端仅 {distance} mm，模板要求至少留 {JAMB} mm。")


def _new_door(room, y):
    kind, span = room["kind"], room["w"]
    max_width = min(MAX_DOOR, span - 2 * JAMB, max(900, room["h"] - 1400))
    width = min(max_width, {"living": 1000, "bathroom": 800}.get(kind, 900))
    if kind == "study":
        left = min(800, (span - width) // 2)
    elif kind == "bedroom":
        left = span - width - min(450, (span - width) // 2)
    else:
        left = (span - width) // 2
    door = {
        "id": "D" + room["id"][1:],
        "name": "入户门" if kind == "living" else room["name"] + "门",
        "roomId": room["id"],
        "axis": "x",
        "x": room["x"] - span / 2 + left + width / 2,
        "y": y,
        "width": width,
        "left": left,
        "right": span - left - width,
        "maxWidth": max_width,
    }
    _check_door(door)
    return door


def create_plan(width=11200, depth=7600, bedrooms=1, bathrooms=1, study=True) -> dict:
    _integer(width, "总宽（mm）", 6500, 24000)
    _integer(depth, "进深（mm）", 5600, 18000)
    _integer(bedrooms, "卧室数", 1, 3)
    _integer(bathrooms, "卫生间数", 1, 2)
    if type(study) is not bool:
        raise ValueError("请确认是否需要书房。")
    clear_width = width - 2 * EXTERIOR
    north, south = _rows(clear_width, bedrooms, bathrooms, study)
    corridor = min(1500, max(1000, round(depth * .158))) if len(south) > 1 else 0
    split = depth // 2 if not corridor else (depth - corridor) // 2
    bottom = split + PARTITION
    south_y = bottom + corridor + PARTITION
    plan = dict(width=width, depth=depth, bedrooms=bedrooms, bathrooms=bathrooms,
                study=study, rooms=[], doors=[])
    nr = len(north)
    for band, row in (("north", north), ("south", south)):
        x = EXTERIOR
        for idx, (info, w) in enumerate(zip(row, _split(clear_width, row))):
            kind, name = info[:2]
            passage = 0
            if band == "north":
                number = idx + 2
                y, h, door_y = EXTERIOR, split - EXTERIOR, split + PARTITION // 2
            elif kind == "living":
                number = 1
                y, h = bottom, depth - EXTERIOR - bottom
                door_y = depth - EXTERIOR // 2
                passage = (clear_width - w) * corridor
            else:
                number = 1 + nr + idx
                y, h = south_y, depth - EXTERIOR - south_y
                door_y = y - PARTITION // 2
            room = {
                "id": f"R{number:02d}", "name": name, "kind": kind,
                "band": "living" if kind == "living" else band,
                "x": x + w / 2, "y": y + h / 2, "w": w, "h": h,
                "area": round((w * h + passage) / 1_000_000, 2),
            }
            plan["rooms"].append(room)
            plan["doors"].append(_new_door(room, door_y))
            x += w + PARTITION
    for key in ("rooms", "doors"):
        plan[key].sort(key=lambda obj: obj["id"])
    return plan


def _name(value):
    if not isinstance(value, str) or not _NAME.fullmatch(value) or value != value.strip():
        raise ValueError("房名限 1 至 8 个字，支持中文、字母、数字、空格和间隔符。")
    return value


def _position(door, room, left, width):
    door.update(left=left, width=width, right=room["w"] - left - width,
                x=room["x"] - room["w"] / 2 + left + width / 2)
    _check_door(door)


def _checked(plan) -> dict:
    """Rebuild from trusted parameters. Only names, door offsets and widths vary."""
    invalid = "工程数据不完整或已被修改，请选择有效的 Lino CAD 工程。"
    if not isinstance(plan, dict):
        raise ValueError(invalid)
    base = create_plan(**{k: plan.get(k) for k in ("width", "depth", "bedrooms", "bathrooms", "study")})
    for field in ("rooms", "doors"):
        items = plan.get(field)
        if not isinstance(items, list) or len(items) != len(base[field]) or not all(isinstance(r, dict) for r in items):
            raise ValueError(invalid)
    for room, door, old_room, old_door in zip(base["rooms"], base["doors"], plan["rooms"], plan["doors"]):
        room["name"] = _name(old_room.get("name"))
        if room["kind"] != "living":
            door["name"] = room["name"] + "门"
        left, width = old_door.get("left"), old_door.get("width")
        if type(left) is not int or type(width) is not int:
            raise ValueError(invalid)
        _position(door, room, left, width)
    if len({r["name"] for r in base["rooms"]}) != len(base["rooms"]):
        raise ValueError("房名重复，请区分各房间名称。")
    if plan != base:
        raise ValueError(invalid)
    return base


def validate_plan(plan) -> None:
    _checked(plan)


def edit_plan(plan: dict, op: dict[str, Any]) -> dict:
    result = _checked(plan)
    if not isinstance(op, dict):
        raise ValueError("无法识别改图指令。")
    action, target = op.get("op"), op.get("target")
    if action not in ("move_door", "resize_door", "rename_room"):
        raise ValueError("当前可移动门、修改门宽或更改房名。")
    for room, door in zip(result["rooms"], result["doors"]):
        if action == "rename_room" and room["id"] == target:
            name = _name(op.get("name"))
            if any(r["name"] == name and r["id"] != target for r in result["rooms"]):
                raise ValueError(f"已有名为“{name}”的房间，请换一个名称。")
            room["name"] = name
            if room["kind"] != "living":
                door["name"] = name + "门"
            return result
        if door["id"] == target and action == "move_door":
            delta = _integer(op.get("delta"), "移动距离（mm）", -24000, 24000)
            _position(door, room, door["left"] + delta, door["width"])
            return result
        if door["id"] == target and action == "resize_door":
            width = _integer(op.get("width"), "门洞宽度（mm）", MIN_DOOR, door["maxWidth"])
            # The left hinge stays fixed on width changes.
            _position(door, room, door["left"], width)
            return result
    raise ValueError("图纸中找不到指定对象，请重新选择房间或门。")


def drawing(plan) -> dict:
    return drawing_primitives.preview(_checked(plan))


def export_dxf(plan) -> bytes:
    return drawing_primitives.export(_checked(plan))
