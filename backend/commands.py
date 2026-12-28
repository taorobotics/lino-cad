"""Validated editing operations shared by FastAPI and the browser worker."""
from __future__ import annotations

from typing import Literal, Annotated

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter

from . import geometry as cad


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Create(Strict):
    op: Literal["create"]
    width: int
    depth: int
    bedrooms: int
    bathrooms: int
    study: bool


class Move(Strict):
    op: Literal["move_door"]
    target: str
    delta: int


class Resize(Strict):
    op: Literal["resize_door"]
    target: str
    width: int


class Rename(Strict):
    op: Literal["rename_room"]
    target: str
    name: str


class MoveFurniture(Strict):
    op: Literal["move_furniture"]
    target: str = Field(pattern=r"^F[0-9]{2,4}$")
    dx: int = Field(ge=-60000, le=60000)
    dz: int = Field(ge=-60000, le=60000)


class RotateFurniture(Strict):
    op: Literal["rotate_furniture"]
    target: str = Field(pattern=r"^F[0-9]{2,4}$")
    turns: int = Field(ge=-1, le=2)


class Show(Strict):
    op: Literal["annotate"]


class Reply(Strict):
    op: Literal["reply"]
    text: str = Field(min_length=1, max_length=1200)


Operation = Annotated[Create | Move | Resize | Rename | MoveFurniture | RotateFurniture | Show | Reply,
                      Field(discriminator="op")]
parse_op = TypeAdapter(Operation)


class PlanData(Strict):
    plan: dict


class OperationRequest(Strict):
    plan: dict | None = None
    command: Operation


class Turn(Strict):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=1500)


class Chat(Strict):
    message: str = Field(min_length=1, max_length=600)
    plan: dict | None = None
    selected: str | None = None
    history: list[Turn] = Field(default_factory=list, max_length=8)
    mode: Literal["ai", "local"]
    locale: Literal["zh", "zh-Hant", "en", "ja"] = "zh"


def present(plan):
    return {"plan": plan, "drawing": cad.drawing(plan)}


def execute(op, plan, restored=None):
    if restored:
        from . import trace_studio
    params = op.model_dump()
    result = {"command": params}
    if isinstance(op, Reply):
        return {**result, "message": op.text}
    if isinstance(op, (MoveFurniture, RotateFurniture)):
        if not restored:
            raise ValueError("请先打开图片或 PDF 还原的三维工程。")
        if isinstance(op, RotateFurniture) and op.turns == 0:
            raise ValueError("请选择顺时针、逆时针旋转 90° 或调头 180°。")
        source, shape = restored
        revised = trace_studio.edit(source, shape, params)
        old = next(f for f in source["furniture"] if f["id"] == op.target)
        new = next(f for f in revised["furniture"] if f["id"] == op.target)
        offsets = []
        for axis, span, sides in (("x", "w", "左右"), ("z", "d", "上下")):
            delta = new[axis] - old[axis] + (new[span] - old[span]) / 2
            if delta:
                offsets.append(f"向{sides[int(delta > 0)]}移 {abs(delta):g} mm")
        if isinstance(op, RotateFurniture):
            offsets.insert(0, {1:"顺时针旋转 90°", -1:"逆时针旋转 90°", 2:"旋转 180°"}[op.turns])
        message = f"{old['name']} {op.target} 预览已更新，{'，'.join(offsets)}。确认后应用修改。"
        return {**result, **trace_studio.present(revised, shape), "message":message}
    if restored:
        source,shape = restored
        if isinstance(op, Show):
            return {**result, "message": "已显示门号与门洞宽度。DXF 保留原生门宽标注。"}
        revised = trace_studio.edit(source,shape,params)
        d = next(d for d in revised["doors"] if d["id"]==op.target)
        directions = "上下" if d["axis"]=="y" else "左右"
        desc = (f"向{directions[int(op.delta>0)]}移动 {abs(op.delta)} mm" if isinstance(op,Move)
                else f"门洞宽度调至 {op.width} mm")
        message = f"{d['id']} {desc}。请在双视图核对门扇开启范围，再应用修改。"
        return {**result, **trace_studio.present(revised,shape), "message":message}
    if isinstance(op, Create):
        new = cad.create_plan(**op.model_dump(exclude={"op"}))
        description = f"{new['bedrooms']} 室 1 厅 {new['bathrooms']} 卫" + ("，另带书房" if new["study"] else "")
        message = f"已绘制 {description}。外轮廓 {new['width']} × {new['depth']} mm，已标注分间、门窗和房间面积。"
    elif not plan:
        raise ValueError("请先创建一套户型。")
    elif isinstance(op, Show):
        return {**result, "message": "已打开尺寸图层，导出 DXF 时将保留原生尺寸标注。"}
    else:
        if isinstance(op, Move) and not op.delta:
            raise ValueError("移动距离不能为零。")
        new = cad.edit_plan(plan, params)
        if new == plan:
            raise ValueError("这个值与当前图纸一致，无需修改。")
        if isinstance(op, Rename):
            before = next(r for r in plan["rooms"] if r["id"] == op.target)
            message = f"将{before['name']}改名为{op.name}。"
        else:
            door = next(d for d in new["doors"] if d["id"] == op.target)
            change = (f"向{'右' if op.delta > 0 else '左'}移动 {abs(op.delta)} mm"
                      if isinstance(op, Move) else f"洞宽调至 {op.width} mm")
            message = f"{door['name']} {change}。两侧墙段为 {door['left']} 和 {door['right']} mm，门洞宽 {door['width']} mm。"
    return {**result, **present(new), "message": message}
