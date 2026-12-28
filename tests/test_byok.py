"""BYOK integration tests. Only ASGI and in-memory provider transports are used."""
import asyncio
import importlib.util
import json
import os
from pathlib import Path
import sys
from types import SimpleNamespace

import dotenv
import httpx
import pytest
from fastapi.testclient import TestClient
from httpx import AsyncClient

from backend import ai, pages


KEY_A = "sk-fake-a-only-for-tests"
KEY_B = "fake-b-only-for-tests"
PERSONAL = "fake-personal-only-for-tests"
CUSTOM = "https://gateway.example.org:8443/compatible/v1"
CHAT = {"mode": "ai", "message": "怎样选择其他房间？"}


def headers(provider="deepseek", model="deepseek-a", key=KEY_A):
    return {"Authorization": f"Bearer {key}", "X-Lino-Provider": provider, "X-Lino-Model": model}


def result(response, expected=200):
    for key in (KEY_A, KEY_B, PERSONAL):
        assert key not in response.text
        assert key not in str(response.headers)
    assert response.status_code == expected
    assert response.headers["cache-control"] == "no-store"
    return response.json()


def completion(text):
    content = json.dumps({"op": "reply", "text": text})
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


@pytest.fixture
def provider(monkeypatch):
    """Keep httpx formatting and response handling, refuse any unscripted call."""
    def respond(*replies):
        requests = []
        queue = iter(replies)

        async def dispatch(request):
            requests.append(request)
            reply = next(queue, None)
            if reply is None:
                pytest.fail("Unexpected provider call")
            if isinstance(reply, Exception):
                raise reply
            return await reply(request) if callable(reply) else reply

        def client(**kwargs):
            assert kwargs["trust_env"] is False
            return AsyncClient(transport=httpx.MockTransport(dispatch), **kwargs)

        monkeypatch.setattr(httpx, "AsyncClient", client)
        return requests

    respond()
    return respond


@pytest.fixture
def server(monkeypatch, provider, request):
    # Import a fresh app under its own name. Never read .env or the user's settings,
    # even if another test module previously imported a privately configured app.
    monkeypatch.setattr(dotenv, "load_dotenv", lambda *a, **kw: False)
    env = {"DEEPSEEK_API_KEY": PERSONAL, "DEEPSEEK_MODEL": "personal-model"}
    monkeypatch.setattr(os, "environ", {**env, **getattr(request, "param", {})})
    monkeypatch.setattr(ai, "_deepseek_key", lambda: pytest.fail("Public app looked up a personal key"))
    spec = importlib.util.spec_from_file_location("backend._byok_main", Path(ai.__file__).with_name("main.py"))
    module = importlib.util.module_from_spec(spec)
    monkeypatch.setitem(sys.modules, spec.name, module)
    spec.loader.exec_module(module)
    return module


@pytest.fixture
def api(server):
    with TestClient(server.app) as client:
        yield client


def test_public_by_default_even_when_personal_settings_exist(server, api):
    assert server.PUBLIC and not server.model.key
    status = result(api.get("/api/status"))
    assert not status["enabled"] and status["name"] != "personal-model"
    assert "customBaseUrl" not in status
    result(api.post("/api/chat", json=CHAT), 503)
    result(api.post("/api/check", json={}), 400)
    assert result(api.get("/api/status", headers=headers())) == status


@pytest.mark.parametrize("credentials", [{}, headers()])
def test_local_rules_never_contact_a_provider(api, credentials):
    data = {"mode": "local", "message": "画 12 米 × 8 米的两室一厅一卫"}
    answer = result(api.post("/api/chat", headers=credentials, json=data))
    assert answer["source"] == "本地指令"
    assert answer["command"]["op"] == "create" and answer["plan"]["bedrooms"] == 2


@pytest.mark.parametrize("locale,language,text", [
    (None, "简体中文", "请点选房间。"),
    ("zh", "简体中文", "请点选房间。"),
    ("zh-Hant", "繁体中文", "請點選房間。"),
    ("en", "英语", "Select a room."),
    ("ja", "日语", "部屋を選んでください。"),
])
def test_reply_language_for_http_and_pages(api, provider, locale, language, text):
    payload = CHAT if locale is None else {**CHAT, "locale": locale}
    calls = provider(completion(text), completion(text))
    response = result(api.post("/api/chat", headers=headers(), json=payload))
    access = {"provider": "deepseek", "model": "deepseek-a", "key": KEY_A}
    worker = asyncio.run(pages.route("chat", payload, None, access))
    assert response == worker
    assert response["message"] == text and response["command"] == {"op": "reply", "text": text}
    assert len(calls) == 2
    for request in calls:
        system, user = json.loads(request.content)["messages"]
        assert "reply.text" in system["content"] and language in system["content"]
        assert user["content"] == ai.model_input(CHAT["message"], None, None, [])


@pytest.mark.parametrize("locale", ["fr", "en-US", None, 1])
def test_invalid_locale_rejected_before_provider(api, provider, locale):
    calls = provider()
    payload = {**CHAT, "locale": locale}
    result(api.post("/api/chat", headers=headers(), json=payload), 422)
    access = {"provider": "deepseek", "model": "deepseek-a", "key": KEY_A}
    error = asyncio.run(pages.dispatch("chat", json.dumps(payload), None, json.dumps(access)))
    assert "error" in json.loads(error)
    assert not calls


def test_trace_reply_language_keeps_command_format(provider):
    plan = {"kind": "trace", "width": 11000, "depth": 7800, "doors": []}
    calls = provider(completion("Select a door."))
    model = ai.Model(key=KEY_A)
    reply = asyncio.run(model.propose("How do I move a door?", plan, None, [], locale="en"))
    assert reply == {"op": "reply", "text": "Select a door."}
    system = json.loads(calls[0].content)["messages"][0]["content"]
    assert "reply.text" in system and "英语" in system and "简短中文回答" not in system
    assert '"op":"move_door"' in system and '"op":"rotate_furniture"' in system


def test_locale_is_not_an_operation_field(api, provider):
    invalid = json.dumps({"op": "reply", "text": "Select a door.", "locale": "en"})
    provider(httpx.Response(200, json={"choices": [{"message": {"content": invalid}}]}))
    result(api.post("/api/chat", json={**CHAT, "locale": "en"}, headers=headers()), 422)


def test_provider_catalog():
    assert {"deepseek", "linoroute", "openai", "gemini", "dashscope", "openrouter", "siliconflow"} <= ai.PROVIDERS.keys()
    assert "custom" not in ai.PROVIDERS
    for code, entry in ai.PRESETS.items():
        client = ai.Model(provider=code, key=KEY_A)
        assert client.base == entry["base"] == ai.PROVIDERS[code]
        assert client.name == entry["models"][0] == ai.DEFAULT_MODELS[code]


def check_pair(api, provider, credentials, base, listed=True):
    service, model = credentials["X-Lino-Provider"], credentials["X-Lino-Model"]
    models = {"data": [{"id": model if listed else "another", "note": KEY_A}]}
    calls = provider(httpx.Response(200, json=models), completion("请点击房间。"))
    assert result(api.post("/api/check", headers=credentials, json={})) == {"listed": listed}
    answer = result(api.post("/api/chat", headers=credentials, json=CHAT))
    title = "Custom" if service == "custom" else ai.PRESETS[service]["name"]
    assert answer["message"] == "请点击房间。"
    assert answer["source"] == (model if service == "deepseek" else title + " · " + model)
    lookup, chat = calls
    assert (lookup.method, str(lookup.url), lookup.content) == ("GET", base + "/models", b"")
    assert (chat.method, str(chat.url)) == ("POST", base + "/chat/completions")
    for call in calls:
        assert call.headers.get_list("authorization") == ["Bearer " + KEY_A]
        assert not any(k.startswith("x-lino-") for k in call.headers)
        assert KEY_A.encode() not in call.content and PERSONAL.encode() not in call.content
    body = json.loads(chat.content)
    assert body["model"] == model
    assert ("thinking" in body) == (service == "deepseek")
    assert 0 < body["max_tokens"] <= 1024
    assert ("temperature" in body) == (service == "deepseek")


@pytest.mark.parametrize("service", ai.PROVIDERS)
def test_fixed_endpoints_model_lookup_and_chat(api, provider, service):
    model = "vendor/model-b:free" if service == "linoroute" else ai.DEFAULT_MODELS[service]
    check_pair(api, provider, headers(service, model), ai.PROVIDERS[service], listed=service != "linoroute")


@pytest.mark.parametrize("server", [{"LINO_CUSTOM_BASE_URL": CUSTOM + "/"}], indirect=True)
def test_server_custom_endpoint_uses_only_the_admin_url(api, provider):
    assert result(api.get("/api/status"))["customBaseUrl"] == CUSTOM
    credentials = {**headers("custom", "org/model"), "X-Lino-Base-Url": CUSTOM}
    check_pair(api, provider, credentials, CUSTOM)
    calls = provider(httpx.Response(307, headers={"location": "https://other.example.org/models"}))
    result(api.post("/api/check", headers=credentials, json={}), 502)
    assert len(calls) == 1


@pytest.mark.parametrize("server", [{}, {"LINO_CUSTOM_BASE_URL": CUSTOM}], indirect=True)
def test_server_rejects_missing_or_unapproved_destinations(api, server, provider, monkeypatch):
    monkeypatch.setattr(server, "model", ai.Model(key=PERSONAL))
    custom = headers("custom", "org/model")
    ack = ("X-Lino-Base-Url", CUSTOM)
    invalid = [
        [ack], [*custom.items(), ack, ack], [*headers().items(), ack], list(custom.items()),
        [*custom.items(), ("X-Lino-Base-Url", "https://other.example.org/v1")],
        [*custom.items(), ("X-Lino-Base-Url", CUSTOM + "/")],
        [*custom.items(), ("X-Lino-Base-Url", CUSTOM + "?" + KEY_A)],
    ]
    if not server.CUSTOM_BASE_URL:
        invalid.append([*custom.items(), ack])
    calls = provider()
    for path in ("/api/chat", "/api/check"):
        for credentials in invalid:
            result(api.post(path, json=CHAT, headers=credentials), 400)
    assert not calls


@pytest.mark.parametrize("service", [code for code in ai.PROVIDERS if code != "deepseek"] + ["custom"])
def test_non_deepseek_client_never_inherits_private_settings(server, service):
    with pytest.raises(ValueError, match="密钥"):
        ai.Model(provider=service, name="demo", base_url=CUSTOM if service == "custom" else None)


@pytest.mark.parametrize("service", [*ai.PROVIDERS, "custom"])
def test_pages_fixed_and_custom_transports(monkeypatch, service):
    access = {"provider": service, "model": "org/model", "key": KEY_A}
    if service == "custom":
        access["baseUrl"] = CUSTOM + "/"
    base = ai.PROVIDERS.get(service, CUSTOM)
    seen = []

    async def fetch(url, **options):
        seen.append((options["method"], url))
        assert options["redirect"] == "error" and options["credentials"] == "omit"
        assert options["referrerPolicy"] == "no-referrer"
        assert options["headers"]["Authorization"] == f"Bearer {KEY_A}"
        if options["method"] == "GET":
            assert "body" not in options
            payload = {"data": [{"id": access["model"]}]}
        else:
            assert json.loads(options["body"])["model"] == access["model"]
            payload = completion("OK").json()

        async def text():
            return json.dumps(payload)

        return SimpleNamespace(ok=True, status=200, text=text)

    monkeypatch.setattr(sys, "platform", "emscripten")
    monkeypatch.setitem(sys.modules, "js", SimpleNamespace(globalThis=SimpleNamespace()))
    monkeypatch.setitem(sys.modules, "pyodide.http", SimpleNamespace(pyfetch=fetch))
    assert asyncio.run(pages.route("check", {}, None, access)) == {"listed": True}
    answer = asyncio.run(pages.route("chat", CHAT, None, access))
    assert answer["message"] == "OK" and answer["source"] == pages.customer(access).source
    assert seen == [("GET", base + "/models"), ("POST", base + "/chat/completions")]


def test_pages_custom_only_in_browser_and_no_preset_override(monkeypatch):
    access = {"provider": "custom", "model": "org/model", "key": KEY_A, "baseUrl": CUSTOM}
    with pytest.raises(ValueError):
        pages.customer(access)
    monkeypatch.setattr(sys, "platform", "emscripten")
    for service in ai.PROVIDERS:
        with pytest.raises(ValueError):
            pages.customer({**access, "provider": service})


@pytest.mark.parametrize("url", [
    None, 10, "", "http://gateway.example.org", "https://127.0.0.1", "https://localhost",
    "https://user:pass@gateway.example.org", "https://gateway.example.org:65536",
    "https://x..example.org", "https://-x.example.org", "https://gateway.example.org\\other",
    "https://gateway.example.org/\n", CUSTOM + "#", CUSTOM + "?k=" + KEY_A,
    CUSTOM + "/../x", CUSTOM + "/%2e", CUSTOM + "/sk-other", CUSTOM + "/" + KEY_B,
])
def test_invalid_pages_custom_address_never_reaches_fetch(monkeypatch, url):
    monkeypatch.setattr(sys, "platform", "emscripten")
    monkeypatch.setattr(ai, "_browser_request", lambda *a: pytest.fail("Unexpected browser request"))
    access = {"provider": "custom", "key": KEY_B, "model": "org/model", "baseUrl": url}
    response = asyncio.run(pages.dispatch("check", "{}", None, json.dumps(access)))
    assert "error" in json.loads(response) and KEY_A not in response and KEY_B not in response


@pytest.mark.parametrize("path", ["/api/check", "/api/chat"])
@pytest.mark.parametrize("changes,code", [
    ({"X-Lino-Provider": None}, 400),
    ({"X-Lino-Provider": "https://example.invalid/v1"}, 400),
    ({"X-Lino-Model": None}, 400),
    ({"X-Lino-Model": "two words"}, 400),
    ({"X-Lino-Model": "vendor/" + KEY_A}, 400),
    ({"X-Lino-Model": KEY_B, "Authorization": "Bearer " + KEY_B}, 400),
    ({"X-Lino-Model": KEY_A, "Authorization": "Bearer " + KEY_B}, 400),
    ({"Authorization": None}, 401),
    ({"Authorization": "Basic " + KEY_A}, 401),
    ({"Authorization": "Bearer short"}, 401),
])
def test_invalid_credentials_never_fall_back_to_a_server_key(api, server, monkeypatch, path, changes, code):
    monkeypatch.setattr(server, "model", ai.Model(key=PERSONAL))
    credentials = {k: v for k, v in (headers() | changes).items() if v is not None}
    result(api.post(path, json=CHAT, headers=credentials), code)


@pytest.mark.parametrize("name,duplicate,code", [
    ("Authorization", "Bearer " + KEY_B, 401),
    ("X-Lino-Provider", "linoroute", 400),
    ("X-Lino-Model", "different-model", 400),
])
def test_ambiguous_headers_are_rejected_before_forwarding(api, name, duplicate, code):
    credentials = [*headers().items(), (name, duplicate)]
    result(api.post("/api/check", json={}, headers=credentials), code)


@pytest.mark.parametrize("body", [
    {**CHAT, "api_key": KEY_A},
    {**CHAT, "message": {"key": KEY_A}},
    {**CHAT, "history": [{"role": "system", "content": KEY_A}]},
])
def test_request_validation_never_reflects_input(api, body):
    result(api.post("/api/chat", headers=headers(), json=body), 422)


@pytest.mark.parametrize("path,error", [("/api/check", 502), ("/api/chat", 503)])
@pytest.mark.parametrize("status", [401, 403])
def test_bad_key_errors_hide_provider_details(api, provider, path, error, status):
    calls = provider(httpx.Response(status, text="rejected " + KEY_A))
    response = result(api.post(path, json=CHAT, headers=headers()), error)
    assert "密钥" in response["detail"] and "rejected" not in response["detail"]
    assert len(calls) == 1


@pytest.mark.parametrize("failure", [
    httpx.Response(200, text=KEY_A),
    httpx.Response(200, json={"data": {"id": KEY_A}}),
    httpx.Response(200, json={"error": KEY_A}),
    httpx.Response(429, text=KEY_A),
    httpx.ConnectTimeout(KEY_A),
])
def test_failed_model_list_is_distinct_from_an_unlisted_model(api, provider, failure):
    calls = provider(failure)
    result(api.post("/api/check", json={}, headers=headers()), 502)
    assert len(calls) == 1


@pytest.mark.parametrize("escaped", [False, True])
def test_model_cannot_echo_a_key_in_its_reply(api, provider, escaped):
    reply = completion("回显 " + KEY_A)
    if escaped:
        body = reply.json()
        message = body["choices"][0]["message"]
        message["content"] = message["content"].replace(KEY_A, r"\u0073" + KEY_A[1:])
        reply = httpx.Response(200, json=body)
    provider(reply)
    result(api.post("/api/chat", json=CHAT, headers=headers()), 503)


def test_overlapping_users_and_followup_without_credentials(server, api, provider):
    barrier = asyncio.Barrier(2)
    users = [
        ("deepseek", "https://api.deepseek.com/chat/completions", "model-a", KEY_A, "如何选择房间？"),
        ("linoroute", "https://linoroute.com/v1/chat/completions", "model-b", KEY_B, "怎么查看面积？"),
    ]

    async def reply(request):
        await asyncio.wait_for(barrier.wait(), timeout=3)
        return completion(json.loads(request.content)["model"])

    async def send():
        async with AsyncClient(transport=httpx.ASGITransport(app=server.app), base_url="http://testserver") as browser:
            return await asyncio.gather(*(
                browser.post("/api/chat", json={**CHAT, "message": message}, headers=headers(service, model, key))
                for service, _, model, key, message in users
            ))

    before = result(api.get("/api/status"))
    calls = provider(reply, reply)
    responses = asyncio.run(send())
    assert len(calls) == 2
    for response, (_, url, model, key, message) in zip(responses, users, strict=True):
        call, = [request for request in calls if str(request.url) == url]
        assert call.headers.get_list("authorization") == ["Bearer " + key]
        body = json.loads(call.content)
        assert body["model"] == model
        assert json.loads(body["messages"][-1]["content"])["用户要求"] == message
        answer = result(response)
        assert answer["message"] == model and model in answer["source"]
    assert result(api.get("/api/status")) == before
    result(api.post("/api/chat", json=CHAT), 503)
    assert not server.model.key
