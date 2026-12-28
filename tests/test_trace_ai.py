"""Exercise the vision adapter with a synthetic JPEG and no external requests."""
import asyncio
import base64
import json

import cv2 as cv
import httpx
import numpy as np
import pytest

from backend.ai import Model, PROVIDERS
from backend.trace_ai import classify

KEY = "fake-vision-key-for-tests"
FEATURES = [
    {"id": "1", "box": [14, 25, 77, 35], "axis": "x", "lines": 3, "hint": "window"},
    {"id": "2", "box": [80, 40, 92, 90], "axis": "y", "lines": 2, "hint": "wall"},
    {"id": "3", "box": [12, 66, 34, 78], "axis": "x", "lines": 2, "hint": "detail"},
]


@pytest.fixture(scope="module")
def image():
    pixels = np.full((100, 100, 3), 255, dtype=np.uint8)
    for feature in FEATURES:
        x1, y1, x2, y2 = feature["box"]
        cv.rectangle(pixels, (x1, y1), (x2, y2), (0, 0, 0))
        cv.putText(pixels, feature["id"], (x1, y1 - 3), cv.FONT_HERSHEY_SIMPLEX, .4, (0, 0, 255))
    ok, jpeg = cv.imencode(".jpg", pixels)
    assert ok
    return "data:image/jpeg;base64," + base64.b64encode(jpeg).decode("ascii")


@pytest.fixture(autouse=True)
def provider(monkeypatch):
    # A second call would resend private image data. Refuse retries and redirects.
    original = httpx.AsyncClient

    def respond(reply=None):
        calls = []

        def dispatch(request):
            assert reply is not None and not calls
            calls.append(request)
            if isinstance(reply, Exception):
                raise reply
            return reply

        def client(**kwargs):
            assert kwargs["trust_env"] is False
            return original(transport=httpx.MockTransport(dispatch), **kwargs)

        monkeypatch.setattr(httpx, "AsyncClient", client)
        return calls

    respond()
    return respond


def completion(text, *, finish="stop", refusal=None):
    message = {"content": text, "refusal": refusal}
    return httpx.Response(200, json={"choices": [{"message": message, "finish_reason": finish}]})


def run(image, features=FEATURES, **config):
    return asyncio.run(classify(Model(key=KEY, **config), features, image))


@pytest.mark.parametrize("service", [*PROVIDERS, "custom"])
def test_only_the_crop_and_whitelisted_geometry_are_forwarded(provider, image, service):
    name = "vision/custom"
    base = PROVIDERS.get(service, "https://gateway.example.org/v1")
    labels = {"2": "window", "1": "wall", "3": "detail"}
    calls = provider(completion(json.dumps(labels)))
    features = [dict(item, filename="private-name.pdf", note="private note") for item in FEATURES]
    assert run(image, features, provider=service, name=name, base_url=base if service == "custom" else None) == labels
    request, = calls
    assert request.method == "POST" and str(request.url) == base + "/chat/completions"
    assert request.headers["authorization"] == "Bearer " + KEY
    assert KEY.encode() not in request.content and b"private" not in request.content
    body = json.loads(request.content)
    assert body["model"] == name
    assert ("thinking" in body) == (service == "deepseek")
    system, user = body["messages"]
    assert system["role"] == "system" and user["role"] == "user"
    text, crop = user["content"]
    assert json.loads(text["text"]) == FEATURES
    assert crop == {"type": "image_url", "image_url": {"url": image}}


@pytest.mark.parametrize("raw", [
    '{"2":"window","hint":"wall","4":"wall","1":"door","3":{"op":"draw"}}',
    '{"1":"wall","2":"window","1":"detail","3":false}',
    '<think>ignored</think>\n```json\n{"2":"window"}\n```',
    json.dumps({"2": "window", "3": KEY, KEY: "wall"}),
])
def test_partial_results_do_not_override_other_features(provider, image, raw):
    provider(completion(raw))
    assert run(image) == {"2": "window"}


def test_sixty_candidates_and_no_candidates(provider, image):
    assert run(image, []) == {}
    features = [dict(FEATURES[0], id=str(i + 1)) for i in range(60)]
    labels = {item["id"]: "wall" for item in features}
    provider(completion(json.dumps(labels)))
    assert run(image, features) == labels


@pytest.mark.parametrize("features", [
    FEATURES + [FEATURES[0]],
    [dict(FEATURES[0], id="1: instruction")],
    [dict(FEATURES[0], hint="other")],
    [dict(FEATURES[0], id=str(i)) for i in range(61)],
])
def test_invalid_candidates_never_leave_the_server(image, features):
    with pytest.raises(RuntimeError):
        run(image, features)


@pytest.mark.parametrize("image_url", [
    "https://example.invalid/image.jpg", "data:image/jpeg;base64,@@", "data:image/jpeg;base64,YWJj",
])
def test_no_external_urls_or_broken_crops(image_url):
    with pytest.raises(RuntimeError):
        run(image_url)


def test_no_credentials_means_no_ai_result(image):
    with pytest.raises(RuntimeError, match="密钥"):
        asyncio.run(classify(Model(key=""), FEATURES, image))


@pytest.mark.parametrize("reply", [
    completion("{}"), completion("not JSON"), completion("[]"), completion(None),
    completion('{"4":"wall","1":"door"}'), completion('{"1":"wall"}', refusal=KEY),
    completion('{"1":"window"}', finish="length"), httpx.Response(200, text=KEY),
    httpx.Response(307, headers={"location": "https://example.invalid/"}),
    httpx.Response(400, text=KEY), httpx.Response(401, text=KEY), httpx.Response(422, text=KEY),
    httpx.Response(429, text=KEY), httpx.Response(502, text=KEY), httpx.ReadTimeout(KEY),
])
def test_failures_never_echo_private_data_or_return_hints_as_ai(provider, image, reply):
    calls = provider(reply)
    with pytest.raises(RuntimeError) as error:
        run(image)
    assert len(calls) == 1
    assert KEY not in str(error.value) and image not in str(error.value)
