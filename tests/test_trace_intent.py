"""Trace edits must be tied to calibrated doors, never inferred from a room name."""
import asyncio
from copy import deepcopy
import json

import httpx
import pytest

from backend.ai import Model, model_input, reconcile
from backend.local_intent import parse_local


@pytest.fixture
def plan():
    doors = [
        dict(id=f"D{i:02d}", name="平开门", axis=axis, x=1200.5, y=3456.25,
             left=350, right=610, width=900, maxWidth=1350, roomId="", extra="private door metadata")
        for i, axis in enumerate("xyxy", 1)
    ]
    return dict(kind="trace", width=10900, depth=8750, rooms=[], doors=doors, traceId="private id",
                trace={"paths": ["private geometry"], "image": "private crop"}, file="private.pdf")


@pytest.mark.parametrize("message,selection,target,delta", [
    ("D01向左移动150毫米", "D04", "D01", -150),
    ("D04向下移10厘米", None, "D04", 100),
    ("d4 上移 0.2 m", "D03", "D04", -200),
    ("Ｄ０１右移１５公分", None, "D01", 150),
    ("把选中的平开门往上挪一下十五厘米", "D04", "D04", -150),
    ("向下平移0.1米", "D02", "D02", 100),
    ("D03 朝右挪三十公分，门宽不变", None, "D03", 300),
    ("把D03往左移半米", None, "D03", -500),
    ("向右移动 250 mm", "D01", "D01", 250),
])
def test_axis_and_measured_direction(plan, message, selection, target, delta):
    original = deepcopy(plan)
    expected = dict(op="move_door", target=target, delta=delta)
    assert parse_local(message, plan, selection) == expected
    assert reconcile(expected, message, plan, selection, []) == (expected, False)
    assert plan == original


@pytest.mark.parametrize("message,selected,target,width", [
    ("D03门宽改为750毫米", None, "D03", 750),
    ("D04 门洞宽度调整到 85 cm", "D01", "D04", 850),
    ("将当前选中的门宽设为八十厘米", "D02", "D02", 800),
    ("门洞加宽5公分", "D02", "D02", 950),
    ("D01门宽减少100毫米", None, "D01", 800),
    ("D04加宽至1.1米", None, "D04", 1100),
])
def test_width_is_absolute_even_after_relative_wording(plan, message, selected, target, width):
    expected = dict(op="resize_door", target=target, width=width)
    assert parse_local(message, plan, selected) == expected
    wrong = dict(op="resize_door", target="D03", width=700)
    assert reconcile(wrong, message, plan, selected, []) == (expected, True)


@pytest.mark.parametrize("message", [
    "显示全部标注", "打开尺寸图层", "自动标注所有门的尺寸", "标注 D04 的门洞宽度", "补全尺寸标注",
])
def test_annotations(plan, message):
    assert parse_local(message, plan) == {"op": "annotate"}


@pytest.mark.parametrize("message,selected,parts", [
    ("D04门洞宽度是多少？", "D01", ("D04", "900 mm", "向上可移 350 mm", "向下可移 610 mm")),
    ("选中的门最多可加宽到多少？", "D01", ("D01", "1350 mm", "向左可移 350 mm", "向右可移 610 mm")),
    ("D02 的中心坐标是多少", None, ("D02", "1200.5", "3456.25")),
    ("共有几扇门？", None, ("4 扇门", "D04")),
    ("这套户型面积多少", None, ("10900 × 8750 mm", "无法")),
])
def test_answers_use_measured_geometry(plan, message, selected, parts):
    answer = parse_local(message, plan, selected)
    assert answer["op"] == "reply" and all(part in answer["text"] for part in parts)
    assert reconcile({"op": "reply", "text": "猜测面积"}, message, plan, selected, []) == (answer, True)


@pytest.mark.parametrize("message", [
    "D01向下移10厘米", "D04向右移100毫米", "D04上下移动10厘米", "D01左移到200mm",
    "D04移100毫米", "D04向下移10", "D04向下挪一点", "D04门宽改为750", "D04右侧100mm",
    "D04向上移-100毫米", "D04下移0cm", "D04下移十到二十厘米", "D04下移100至200毫米", "D04下移10，20毫米",
    "D04上移10厘米然后下移5厘米", "D03和D04上移100毫米", "D03移门并改门宽至750毫米",
    "D99上移20厘米", "把R01门下移10厘米", "把主卧门下移10厘米", "厨房的门上移5厘米",
    "左边那扇门下移5厘米", "窗户下移5厘米", "不要把D04往下移15厘米", "别把D04下移10厘米",
    "D04能向下移10厘米吗？", "D04门宽改为800mm？", "D04门宽改成750毫米可以吗",
    "重新画一套12米×8米的户型", "12×8米两室一厅", "按同样尺寸新建三室", "D04改名为主卧门",
    "把书房改成卧室", "关掉标注", "不要标注", "取消", "导出DXF", "拆掉一堵墙",
])
def test_unverified_operations_cannot_be_accepted_from_a_model(plan, message):
    answer = parse_local(message, plan, "D04")
    assert answer["op"] == "reply"
    for action in ("create", "rename_room", "resize_door", "move_door", "annotate"):
        proposal = dict(op=action, target="D04", delta=100, width=750)
        assert reconcile(proposal, message, plan, "D04", []) == (answer, True)


@pytest.mark.parametrize("selection", [None, "D99", "R03", "private.pdf"])
def test_never_default_to_the_first_generic_door(plan, selection):
    assert parse_local("平开门上移10厘米", plan, selection)["op"] == "reply"
    assert json.loads(model_input("问题", plan, selection, []))["选中"] is None
    plan["doors"] = []
    assert parse_local("向右移10厘米", plan, selection)["op"] == "reply"
    assert parse_local("显示全部标注", plan, selection)["op"] == "annotate"


@pytest.mark.parametrize("first,second", [
    ("D04下移100", "毫米"), ("D04向下移动10", "10厘米"), ("D04下移一点", "10厘米"),
    ("D04移动10厘米", "下"), ("向下移动10厘米", "D04"),
])
def test_follow_up_requires_a_specific_clarification(plan, first, second):
    prompt = parse_local(first, plan)
    assert prompt["op"] == "reply"
    history = [dict(role="user", content=first), dict(role="assistant", content=prompt["text"])]
    expected = dict(op="move_door", target="D04", delta=100)
    assert parse_local(second, plan, history=history) == expected
    assert reconcile(dict(op="create"), second, plan, None, history) == (expected, True)
    history[-1]["content"] = "上次修改已完成。"
    assert parse_local(second, plan, history=history)["op"] == "reply"


def test_selection_change_cancels_pending_edit(plan):
    prompt = parse_local("往下挪一点", plan, "D04")
    history = [dict(role="user", content="往下挪一点"), dict(role="assistant", content=prompt["text"])]
    assert parse_local("10厘米", plan, "D02", history)["op"] == "reply"


def test_trace_model_payload_and_correction(monkeypatch, plan):
    message = "D04向下移10厘米"
    history = [dict(role="assistant", content="private.pdf")]
    model = Model(key="test-only")
    wrong = dict(op="move_door", target="D01", delta=-10)

    async def send(client, request, **kwargs):
        assert str(request.url) == "https://api.deepseek.com/chat/completions"
        assert b"private" not in request.content
        system, user = json.loads(request.content)["messages"]
        assert "还原图" in system["content"] and "axis=y" in system["content"]
        data = json.loads(user["content"])
        assert data["选中"] == "D02" and data["用户要求"] == message and data["最近对话"] == []
        project = data["当前户型"]
        assert project.keys() == {"width", "depth", "doors"}
        assert project["doors"][3].keys() == {"id", "name", "axis", "x", "y", "left", "right", "width", "maxWidth"}
        assert project["doors"][3]["axis"] == "y"
        reply = {"choices": [{"message": {"content": json.dumps(wrong)}}]}
        return httpx.Response(200, json=reply, request=request)

    monkeypatch.setattr(httpx.AsyncClient, "send", send)
    proposal = asyncio.run(model.propose(message, plan, "D02", history))
    assert proposal == wrong
    expected = dict(op="move_door", target="D04", delta=100)
    assert reconcile(proposal, message, plan, "D02", history) == (expected, True)


def test_general_ai_question_keeps_a_nonmutating_answer(plan):
    reply = dict(op="reply", text="请点选门洞，再输入移动方向、数值和单位。")
    assert reconcile(reply, "如何编辑还原图？", plan, None, []) == (reply, False)
