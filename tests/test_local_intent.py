"""The local command mode proposes one change, never mutates the input plan."""
from copy import deepcopy

import pytest

from backend.geometry import create_plan, edit_plan
from backend.local_intent import parse_local


@pytest.fixture
def plan():
    return create_plan()


def conversation(plan, *turns):
    history = []
    for text in turns[:-1]:
        result = parse_local(text, plan, history=history)
        assert result["op"] == "reply"
        history.extend([dict(role="user", content=text), dict(role="assistant", content=result["text"])])
    return parse_local(turns[-1], plan, history=history)


@pytest.mark.parametrize("message", [
    "画一套 12 米 × 8 米，三室两厅两卫，加一间书房",
    "设计 12000x8000 的 3 卧 2 卫带书房的公寓",
    "开间十二米，进深八米，三居双卫，带书房",
    "新建一套１２ｍ＊８ｍ，三房，带书房和两个卫生间",
    "画一套12米宽8米深的三室两卫加书房",
    "宽12米深8米，带书房，三个卧室，卫生间要两个",
    "长十二米宽八米，三室两厅两卫带书房",
    "画个12米长8米宽的三室两卫，加书房",
    "画户型开间12米进深8米，三室两卫，加书房，标上每间房的面积",
    "画个 12x8 三室两卫带书房",
    "12000×8000三室两厅两卫，另带书房",
    "12m x 8m 3室2卫书房",
])
def test_create_dimensions(message):
    result = parse_local(message, None)
    assert result == dict(op="create", width=12000, depth=8000, bedrooms=3, bathrooms=2, study=True)
    create_plan(**{k: v for k, v in result.items() if k != "op"})


def test_study_included_or_additional():
    result = parse_local("画个100平米三室一厅，其中一间做书房", None)
    assert result["bedrooms"] == 2 and result["study"] is True
    assert result["width"] * result["depth"] / 1e6 == pytest.approx(100, abs=.01)
    assert parse_local("画个 80㎡ 两室一厅，不要书房", None)["study"] is False


def test_follow_up_dimensions():
    result = conversation(None, "设计三室两厅两卫，开间 12 米", "进深八点五米")
    assert result == dict(op="create", width=12000, depth=8500, bedrooms=3, bathrooms=2, study=False)
    assert conversation(None, "画一套一室一厅", "80 平")["bedrooms"] == 1
    assert conversation(None, "开间12米，画两室", "八米")["depth"] == 8000


@pytest.mark.parametrize("message", [
    "画个三室", "开间10米", "画套60平宽12米深9米的户型", "画个9x6米五室一厅",
    "画套宽4米深15米的户型", "画套十万平的豪宅",
])
def test_reject_missing_or_impossible_dimensions(message):
    assert parse_local(message, None)["op"] == "reply"


@pytest.mark.parametrize(("message", "amount"), [
    ("把书房门向右移 300 毫米，门宽别变", 300),
    ("书房门往右挪三十公分，更新标注", 300),
    ("D03 右移 0.3m", 300),
    ("d3 右移三百毫米", 300),
    ("把书房门往右移动一千七百毫米", 1700),
    ("书房门右移1,700毫米", 1700),
    ("书房门左移七厘米", -70),
    ("书房门向左移半米", -500),
    ("书房门左移一米二", -1200),
    ("往右挪 D03 20厘米", 200),
    ("卧室不动，书房门左移20厘米，宽度保持900毫米", -200),
])
def test_door_move(plan, message, amount):
    original = deepcopy(plan)
    result = parse_local(message, plan, selected="D01")
    assert result == dict(op="move_door", target="D03", delta=amount)
    assert original == plan


def test_move_and_validate(plan):
    op = parse_local("向右移 30 厘米", plan, "R03")
    updated = edit_plan(plan, op)
    door = updated["doors"][2]
    assert (door["left"], door["width"], door["right"]) == (1100, 900, 1300)
    with pytest.raises(ValueError, match="超出"):
        edit_plan(plan, parse_local("D03 右移 1700 毫米", plan))


def test_follow_up_missing_door_and_distance(plan):
    expected = dict(op="move_door", target="D03", delta=300)
    assert conversation(plan, "书房门右移一点", "三十厘米") == expected
    assert conversation(plan, "书房门移动300毫米", "右") == expected
    assert conversation(plan, "书房门右移300", "毫米") == expected
    assert conversation(plan, "往右挪一点", "书房门", "300 毫米") == expected
    assert conversation(plan, "书房门右移一点", "取消")["op"] == "reply"
    history = [dict(role="user", content="D03 左移 200 mm"), dict(role="assistant", content="已提交变更。")]
    assert parse_local("再右移300毫米", plan, history=history) == expected


@pytest.mark.parametrize(("message", "width"), [
    ("把书房的门宽改为1000毫米", 1000),
    ("D03门洞宽度调整为一米", 1000),
    ("书房门加宽十厘米", 1000),
    ("书房门缩窄10cm", 800),
    ("书房门宽改成80公分", 800),
    ("书房门宽由900毫米改成1000毫米", 1000),
    ("把书房门宽度改为1米，标注尺寸", 1000),
])
def test_resize_door(plan, message, width):
    assert parse_local(message, plan) == dict(op="resize_door", target="D03", width=width)


@pytest.mark.parametrize("message", [
    "书房门往右挪一点", "书房门向右移300", "书房门移动 300 毫米", "D06 右移 300mm",
    "书房门往上 30cm", "把沙发右移 300 毫米", "书房门往左移两米还是向右30厘米",
    "书房门向右移 0 毫米", "书房门向右移-200mm", "不要移动书房门", "拆掉卧室墙体",
    "书房门距左墙 800 mm", "移门", "把书房门和厨房门都向右移 20 厘米", "右边那扇门右移200mm",
    "书房门左移10厘米，加宽10厘米", "书房门加宽到800毫米还是1000毫米",
])
def test_do_not_guess(plan, message):
    assert parse_local(message, plan, "D02")["op"] == "reply"


def test_ambiguous_bedroom():
    house = create_plan(13000, 9000, 3, 2, True)
    assert parse_local("卧室门左移200mm", house)["op"] == "reply"
    assert parse_local("卫生间门右移100毫米", house)["op"] == "reply"
    assert parse_local("次卧2门右移150mm", house)["target"] == "D04"


def test_rename_then_edit(plan):
    op = parse_local("把书房改名为「茶室」", plan)
    assert op == dict(op="rename_room", target="R03", name="茶室")
    renamed = edit_plan(plan, op)
    assert parse_local("茶室门右移三十厘米", renamed)["target"] == "D03"
    assert parse_local("R03改成客房", plan) == dict(op="rename_room", target="R03", name="客房")
    assert parse_local("把R03房间改名为茶室", plan) == op
    assert parse_local("书房改名为<script>", plan)["op"] == "reply"


def test_annotation_and_queries(plan):
    assert parse_local("给当前户型补全门窗尺寸标注", plan) == {"op": "annotate"}
    assert parse_local("自动标注所有房间的面积", plan) == {"op": "annotate"}
    assert "900 mm" in parse_local("书房门现在有多宽？", plan)["text"]
    assert "平方米" in parse_local("厨房面积多少", plan)["text"]
