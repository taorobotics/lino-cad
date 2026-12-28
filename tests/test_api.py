"""Exercise the FastAPI boundary and model adapter without starting a model or network."""
import json
from copy import deepcopy
from io import StringIO
from pathlib import Path

import ezdxf
import httpx
import pytest
from fastapi.testclient import TestClient

from backend import main
from backend.ai import Model


def test_deepseek_server_configuration(monkeypatch, tmp_path):
    monkeypatch.setattr(Path, "home", lambda: tmp_path)
    monkeypatch.delenv("DEEPSEEK_API_KEY", raising=False)
    monkeypatch.delenv("DEEPSEEK_MODEL", raising=False)
    assert not Model().ready
    secrets = tmp_path / ".deepseek" / "secrets" / "secrets.json"
    secrets.parent.mkdir(parents=True)
    secrets.write_text("invalid", encoding="utf8")
    assert not Model().ready
    secrets.write_text(json.dumps({"entries": {"deepseek": "from-file"}}), encoding="utf-8-sig")
    assert Model().key == "from-file"
    monkeypatch.setenv("DEEPSEEK_API_KEY", "from-environment")
    model = Model()
    assert model.key == "from-environment"
    assert model.base == "https://api.deepseek.com"
    assert model.status() == dict(enabled=True, name="deepseek-flash", device="external", loading=False)


def test_static_files_do_not_expose_backend_or_config(api):
    for url in ("/.env", "/.env.example", "/backend/ai.py", "/.deepseek/secrets/secrets.json"):
        assert api.get(url).status_code == 404
    assert "test-only" not in api.get("/api/status").text


@pytest.fixture
def api(monkeypatch):
    model = Model()
    model.device = "external"
    model.name = "stub"
    model.base = "https://example.invalid/v1"
    model.key = "test-only"
    model.ready = True
    monkeypatch.setattr(main, "model", model)
    client = TestClient(main.app)
    yield client
    client.close()


@pytest.fixture
def stub(monkeypatch):
    """Substitute the HTTP transport only. Keep real model formatting and parsing."""
    def configure(*responses):
        requests = []

        async def send(_, request, **kwargs):
            assert str(request.url) == "https://example.invalid/v1/chat/completions"
            assert request.headers["authorization"] == "Bearer test-only"
            result = responses[len(requests)]
            requests.append(json.loads(request.content))
            if isinstance(result, int):
                return httpx.Response(result, text="provider details", request=request)
            raw = json.dumps(result, ensure_ascii=False) if isinstance(result, dict) else result
            body = {"choices": [{"message": {"content": raw}}]}
            return httpx.Response(200, json=body, request=request)

        monkeypatch.setattr(httpx.AsyncClient, "send", send)
        return requests

    return configure


def chat(api, message, plan=None, mode="local", **context):
    return api.post("/api/chat", json=dict(mode=mode, message=message, plan=plan, **context))


@pytest.fixture
def plan(api):
    response = chat(api, "画 11.2 米 × 7.6 米的一室一厅一卫，带书房，自动标注")
    assert response.status_code == 200
    data = response.json()
    assert data["source"] == "本地指令" and data["adjusted"] is False
    assert data["command"] == dict(op="create", width=11200, depth=7600, bedrooms=1,
                                   bathrooms=1, study=True)
    assert 'data-layer="dim"' in data["drawing"]["svg"]
    assert 'data-target="D03"' in data["drawing"]["svg"]
    return data["plan"]


def test_local_conversation_and_export(api, plan):
    # A question must not create a plan or silently apply changes.
    first = "书房门向右挪一点，门宽别变"
    follow_up = chat(api, first, plan).json()
    assert follow_up["command"]["op"] == "reply"
    assert "plan" not in follow_up
    history = [dict(role="user", content=first), dict(role="assistant", content=follow_up["message"])]
    result = chat(api, "三十厘米", plan, history=history).json()
    assert result["command"] == dict(op="move_door", target="D03", delta=300)
    door = next(d for d in result["plan"]["doors"] if d["id"] == "D03")
    assert (door["left"], door["width"], door["right"]) == (1100, 900, 1300)
    assert chat(api, "显示全部标注", result["plan"]).json()["command"] == {"op": "annotate"}

    rename = dict(op="rename_room", target="R03", name="茶室")
    update = api.post("/api/plan", json=dict(command=rename, plan=result["plan"])).json()
    current = {"plan": update["plan"]}
    assert "茶室" in update["drawing"]["svg"]
    assert api.post("/api/render", json=current).json()["drawing"] == update["drawing"]
    response = api.post("/api/export", json=current)
    assert response.status_code == 200 and response.headers["content-type"].startswith("application/dxf")
    assert "lino.dxf" in response.headers["content-disposition"]
    document = ezdxf.read(StringIO(response.content.decode("utf-8")))
    entities = document.modelspace()
    assert document.units == 4 and not document.audit().errors
    assert len(entities) == update["drawing"]["count"]
    assert "茶室" in {e.dxf.text for e in entities.query("TEXT")}
    lengths = {round(d.get_measurement()) for d in entities.query("DIMENSION")}
    assert {1100, 900, 1300, 11200, 7600} <= lengths


def test_room_entrance_move(api, plan):
    result = chat(api, '让书房入口向右挪三十公分，宽度不变', plan).json()
    assert result['command'] == {'op': 'move_door', 'target': 'D03', 'delta': 300}


def test_rejected_and_independent_edits(api, plan):
    result = chat(api, "往右移 1700 毫米", plan, selected="D03")
    assert result.status_code == 422 and "100 mm" in result.json()["detail"]
    resized = chat(api, "书房门洞宽度调到 1 米", plan).json()["plan"]
    assert next(d for d in resized["doors"] if d["id"] == "D03")["width"] == 1000
    assert api.post("/api/render", json={"plan": plan}).json()["plan"] == plan
    # No room/door should leak into another stateless request.
    assert chat(api, "书房门右移 300 毫米").json()["command"]["op"] == "reply"


@pytest.mark.parametrize("endpoint", ["render", "chat", "export"])
def test_tampered_project_is_rejected(api, plan, endpoint):
    invalid = deepcopy(plan)
    invalid["doors"][0]["x"] += 5
    data = {"plan": invalid}
    if endpoint == "chat":
        data.update(message="补全尺寸标注", mode="local")
    assert api.post("/api/" + endpoint, json=data).status_code == 422


@pytest.mark.parametrize("command", [
    dict(op="move_door", target="D03", delta="100"),
    dict(op="move_door", target="D03", delta=0),
    dict(op="move_door", target="D03", delta=100, unexpected=True),
    dict(op="move_door", target="D99", delta=100),
    dict(op="rename_room", target="R03", name="<svg>"),
    dict(op="resize_door", target="D03", width=1300),
    dict(op="unknown"),
])
def test_invalid_command(api, plan, command):
    assert api.post("/api/plan", json=dict(plan=plan, command=command)).status_code == 422


def test_model_reply_and_request_context(api, plan, stub):
    calls = stub("<think>private</think>\n" + '```json\n{"op":"reply","text":"可选择另一扇门。"}\n```')
    history = [dict(role="user", content=f"上文{i}") for i in range(6)]
    message = "怎样选择其他房间？"
    result = chat(api, message, plan, mode="ai", selected="D03", history=history).json()
    assert result["message"] == "可选择另一扇门。" and result["source"] == "stub"
    assert "plan" not in result
    body, = calls
    assert body["model"] == "stub" and body["messages"][0]["role"] == "system"
    context = json.loads(body["messages"][-1]["content"])
    assert context["用户要求"] == message and context["选中"] == "D03"
    assert context["最近对话"] == history[-4:]
    assert "svg" not in context["当前户型"]


def test_provider_without_json_mode(api, plan, stub):
    calls = stub(400, {"op": "move_door", "target": "D03", "delta": 300})
    result = chat(api, "书房门右移 300 mm", plan, mode="ai").json()
    assert not result["adjusted"] and result["command"]["delta"] == 300
    assert "response_format" in calls[0] and "response_format" not in calls[1]


def test_model_supplies_meaning_beyond_local_grammar(api, plan, stub):
    message = "主入口往东让出二十厘米"
    assert chat(api, message, plan).json()["command"]["op"] == "reply"
    suggestion = {"op": "move_door", "target": "D01", "delta": 200}
    stub(suggestion)
    result = chat(api, message, plan, mode="ai").json()
    assert result["command"] == suggestion and not result["adjusted"]
    old = next(d for d in plan["doors"] if d["id"] == "D01")
    new = next(d for d in result["plan"]["doors"] if d["id"] == "D01")
    assert new["x"] == old["x"] + 200


def test_explicit_dimensions_take_priority_over_model(api, plan, stub):
    stub(dict(op="move_door", target="D02", delta=-200))
    result = chat(api, "书房门右移 30 厘米", plan, mode="ai").json()
    assert result["adjusted"] is True and result["source"] == "stub"
    assert result["command"] == dict(op="move_door", target="D03", delta=300)


@pytest.mark.parametrize("message", [
    "D03往右挪一点", "书房门移动 200 毫米", "把门移到右边 10 厘米",
    "书房门右移 300", "拆掉书房墙", "不要移动书房门", "移动沙发 2 米",
])
def test_unclear_or_disallowed_edit_overrules_model(api, plan, stub, message):
    stub(dict(op="move_door", target="D03", delta=200))
    result = chat(api, message, plan, mode="ai").json()
    assert result["adjusted"] and result["command"]["op"] == "reply"
    assert "plan" not in result


@pytest.mark.parametrize("invalid", ["not JSON", "[]", "{}", None, 401, 502])
def test_model_unavailable_or_invalid_output(api, plan, stub, invalid):
    stub(invalid)
    response = chat(api, "书房门向右移 300 毫米", plan, mode="ai")
    assert response.status_code == 503 and "detail" in response.json()
    assert "provider details" not in response.text
    assert "plan" not in response.json()


def test_unknown_model_command_is_rejected(api, plan, stub):
    stub(dict(op="remove_wall", target="X"))
    response = chat(api, "调整书房布置", plan, mode="ai")
    assert response.status_code == 422 and "plan" not in response.json()


def test_offline_mode_never_falls_back_silently(api, plan):
    main.model.ready = False
    assert api.get("/api/status").json()["enabled"] is False
    assert chat(api, "书房门向右移 300 毫米", plan, mode="ai").status_code == 503
    assert chat(api, "书房门向右移 300 毫米", plan, mode="local").status_code == 200


def test_bad_client_requests(api):
    assert api.post("/api/chat", content="hello").status_code == 415
    assert api.post("/api/chat", content="{", headers={"content-type": "application/json"}).status_code == 422
    assert api.post("/api/chat", json={}, headers={"sec-fetch-site": "cross-site"}).status_code == 403
    assert chat(api, "  ").status_code == 422
    assert chat(api, "画户型", history=[dict(role="system", content="anything")]).status_code == 422
