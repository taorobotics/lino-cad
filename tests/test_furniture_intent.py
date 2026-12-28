"""Exercise furniture targeting and model reconciliation without an external API."""
import asyncio
from copy import deepcopy
import json

import httpx
import pytest

from backend.ai import Model, model_input, reconcile
from backend.local_intent import parse_local


@pytest.fixture
def plan():
    rows = [
        ("bed", "床 1", 6100, 5000), ("bed", "床 2", 1200, 500), ("bed", "床 3", 6300, 550),
        ("rug", "地毯", 1300, 4100), ("sofa", "沙发", 1500, 4800), ("tv", "电视柜", 900, 4100),
        ("coffee", "茶几", 1800, 5700), ("wardrobe", "衣柜", 180, 300),
        ("kitchenette", "橱柜", 4300, 200), ("sink", "水槽", 4350, 950),
        ("cooktop", "灶台", 4800, 200), ("dining", "餐桌", 4200, 2100),
        ("vanity", "洗手台", 3400, 3000), ("toilet", "马桶", 2800, 2600),
    ]
    furniture = [
        dict(id=f"F{index:02d}", name=name, kind=kind, x=x, z=z, w=2060, d=1640, turn=0, room="private room",
             table=0, scale=1, original="private metadata")
        for index, (kind, name, x, z) in enumerate(rows, 1)
    ]
    door = dict(id="D01", name="平开门", axis="y", x=1000, y=1200, left=310, right=220, width=800, maxWidth=1020)
    return dict(kind="trace", width=10000, depth=7900, rooms=[], doors=[door], furniture=furniture,
                trace={"image": "private image", "paths": ["private path"]}, filename="private.pdf")


@pytest.mark.parametrize("message,selected,target,dx,dz", [
    ("把选中的床向右移动300毫米", "F01", "F01", 300, 0),
    ("把 F01 向右挪 300 毫米", "D01", "F01", 300, 0),
    ("把它向右移 200 毫米", "F05", "F05", 200, 0),
    ("f2 上移十五公分", "F01", "F02", 0, -150),
    ("把左上角的床往下挪10厘米", "F01", "F02", 0, 100),
    ("右上角那张床向左移动0.3米", None, "F03", -300, 0),
    ("第二张床左移100mm", None, "F02", -100, 0),
    ("把床 3 向下移动一百毫米", None, "F03", 0, 100),
    ("1号床往右20cm", None, "F01", 200, 0),
    ("茶几向右平移10厘米，再向上移50毫米", "D01", "F07", 100, -50),
    ("向左挪半米", "F05", "F05", -500, 0),
])
def test_move(plan, message, selected, target, dx, dz):
    before = deepcopy(plan)
    expected = dict(op="move_furniture", target=target, dx=dx, dz=dz)
    assert parse_local(message, plan, selected) == expected
    assert reconcile(expected, message, plan, selected, []) == (expected, False)
    assert reconcile(dict(expected, dx=999), message, plan, selected, []) == (expected, True)
    assert before == plan


@pytest.mark.parametrize("message,selected,target,turns", [
    ("把沙发顺时针旋转90度", None, "F05", 1),
    ("沙发换个方向", "F02", "F05", 1),
    ("沙发调头", None, "F05", 2),
    ("沙发旋转 180 度", None, "F05", 2),
    ("沙发逆时针转九十度", None, "F05", -1),
    ("转动90度", "F01", "F01", 1),
    ("F02 旋转 270°", None, "F02", -1),
    ("把选中的家具逆时针旋转 90°", "F06", "F06", -1),
    ("右下角的床向左转90度", None, "F01", -1),
    ("将第三张床掉头", "F02", "F03", 2),
])
def test_rotation(plan, message, selected, target, turns):
    expected = dict(op="rotate_furniture", target=target, turns=turns)
    assert parse_local(message, plan, selected) == expected
    assert reconcile({"op": "move_door"}, message, plan, selected, []) == (expected, True)


def test_all_display_names(plan):
    for item in plan["furniture"]:
        result = parse_local(item["name"] + "顺时针旋转90度", plan)
        if item["kind"] == "rug":
            assert result["op"] == "reply"
        else:
            assert result == dict(op="rotate_furniture", target=item["id"], turns=1)


@pytest.mark.parametrize("message,selection", [
    ("床向右移20厘米", None), ("上面的床调头", None), ("把选中的床向右挪100毫米", "F05"),
    ("第四张床调头", None), ("把F99转90度", "F01"), ("F01和F02调头", None),
    ("地毯向右移动300毫米", "F05"), ("移动F04向左10厘米", "F03"), ("转动90度", "F04"),
    ("沙发和电视机一起向上移20毫米", None), ("向左挪一步", "F01"), ("沙发向右挪300", None),
    ("F01向下移0cm", None), ("F01向下移-2厘米", None), ("床往左移200毫米或400毫米", "F01"),
    ("沙发转45度", None), ("沙发旋转0度", None), ("沙发向右平移100毫米并调头", None),
    ("请不要调头", "F02"), ("沙发要旋转90度吗？", None), ("沙发的尺寸是多少", None),
    ("D01和F01都往下移动5厘米", None), ("把电视柜左移10厘米再右移20厘米", None),
])
def test_model_cannot_guess_an_unsafe_edit(plan, message, selection):
    answer = parse_local(message, plan, selection)
    assert answer["op"] == "reply"
    wrong = dict(op="rotate_furniture", target="F01", turns=1)
    assert reconcile(wrong, message, plan, selection, []) == (answer, True)


@pytest.mark.parametrize("answer", ["F02", "第二张", "左上角"])
def test_ambiguous_bed_clarification(plan, answer):
    message = "把床向右移二十厘米"
    prompt = parse_local(message, plan)
    assert "F01" in prompt["text"] and "F02" in prompt["text"] and "F04" not in prompt["text"]
    history = [dict(role="user", content=message), dict(role="assistant", content=prompt["text"])]
    assert parse_local(answer, plan, history=history) == dict(op="move_furniture", target="F02", dx=200, dz=0)


def test_door_and_annotation_routing(plan):
    assert "家具" in parse_local("转动90度", plan)["text"]
    assert parse_local("D01上移10cm", plan, "F02") == dict(op="move_door", target="D01", delta=-100)
    assert parse_local("显示全部标注", plan, "F02") == {"op": "annotate"}
    del plan["furniture"]
    assert parse_local("沙发左移10厘米", plan, "D01")["op"] == "reply"
    assert parse_local("往下移100mm", plan, "D01") == dict(op="move_door", target="D01", delta=100)


def test_model_sees_only_relevant_geometry(monkeypatch, plan):
    model = Model(key="synthetic-test-key")
    message = "把选中的床向右移动300毫米"
    history = [dict(role="assistant", content="private filename")]
    assert json.loads(model_input(message, plan, "F04", history))["选中"] is None

    async def send(client, request, **kwargs):
        assert b"private" not in request.content
        system, user = json.loads(request.content)["messages"]
        assert "move_furniture" in system["content"] and "rotate_furniture" in system["content"]
        task = json.loads(user["content"])
        assert task["选中"] == "F01"
        objects = task["当前户型"]["furniture"]
        assert len(objects) == 13 and all(item["kind"] != "rug" for item in objects)
        assert set(objects[0]) == {"id", "name", "kind", "x", "z", "w", "d", "turn"}
        answer = json.dumps(dict(op="move_furniture", target="F04", dx=-300, dz=0))
        return httpx.Response(200, json={"choices": [{"message": {"content": answer}}]}, request=request)

    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    proposal = asyncio.run(model.propose(message, plan, "F01", history))
    expected = dict(op="move_furniture", target="F01", dx=300, dz=0)
    assert reconcile(proposal, message, plan, "F01", history) == (expected, True)
