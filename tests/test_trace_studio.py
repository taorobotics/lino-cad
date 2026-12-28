"""Exercise the calibrated studio with synthetic geometry and no model calls."""
from copy import deepcopy
from io import StringIO
import json
from xml.etree import ElementTree as ET

import ezdxf
from fastapi.testclient import TestClient
import pytest

from backend.main import app
from backend import trace_studio


def _rect(x, y, x2, y2):
    return [[x, y, x2, y, x2, y2, x, y2]]


@pytest.fixture
def source():
    return {
        "width": 1000, "height": 760, "mmPerPixel": 8.0,
        "doors": [
            dict(x=240.0, y=362.0, r=100.0, sx=1, sy=-1, axis="x", score=1.0),
            dict(x=643, y=545, r=95, sx=1, sy=-1, axis="y", score=.93),
        ],
        "paths": {
            "wall": [
                _rect(16, 16, 980, 730) + _rect(38, 38, 958, 708),
                _rect(38, 360, 240, 379), _rect(340, 360, 640, 379),
                _rect(640, 38, 659, 450), _rect(640, 545, 659, 708),
            ],
            "door": [_rect(240, 360, 340, 362), _rect(240, 377, 340, 379),
                     _rect(640, 450, 642, 545), _rect(657, 450, 659, 545)],
            "window": [_rect(170, 16, 420, 18), _rect(170, 36, 420, 38)],
            "detail": [_rect(815, 440, 873, 491)],
        },
    }


@pytest.fixture
def api():
    with TestClient(app) as client:
        yield client


def _post(api, endpoint, **payload):
    response = api.post("/api/" + endpoint, json=payload)
    assert response.status_code == 200, response.text
    return response.json()


def _elements(drawing):
    elements = ET.fromstring("<svg>" + drawing["svg"] + "</svg>")
    indexed = {el.attrib["data-id"]: el for el in elements}
    assert len(indexed) == len(elements) == drawing["count"]
    return indexed


def test_import_move_resize_reopen_and_export(api, source):
    loaded = _post(api, "trace/studio", **source)
    original = loaded["plan"]
    assert (original["kind"], original["width"], original["depth"]) == ("trace", 8000, 6080)
    assert original["trace"] == source
    scene = loaded["drawing"]["scene"]
    assert scene["walls"] and scene["windows"] and len(scene["floor"]) >= 8
    symbols = [el for el in _elements(loaded["drawing"]).values() if el.get("data-layer") == "furniture"]
    assert len(symbols) == len(scene["furniture"])
    assert all(el.get("pointer-events") == "none" for el in symbols)
    assert _elements(loaded["drawing"])["D01-dim"].text == "800"

    moved = _post(api, "plan", plan=original, command=dict(op="move_door", target="D01", delta=240))
    before, after = original["doors"][0], moved["plan"]["doors"][0]
    assert (after["x"], after["left"], after["right"]) == (
        before["x"] + 240, before["left"] + 240, before["right"] - 240)
    assert moved["plan"]["doors"][1] == original["doors"][1]
    revised = _post(api, "plan", plan=moved["plan"],
                    command=dict(op="resize_door", target="D01", width=900))
    assert revised["plan"]["doors"][0]["left"] == after["left"]
    assert revised["plan"]["doors"][0]["x"] == after["x"] + 50
    for part in ("walls", "windows", "floor"):
        assert revised["drawing"]["scene"][part] == scene[part]
    elements = _elements(revised["drawing"])
    assert elements["D01-dim"].text == "900"
    assert all(elements["D01-" + side].attrib["data-layer"] == "wall" for side in ("a", "b"))
    assert elements["D02-leaf"].attrib["d"] == _elements(loaded["drawing"])["D02-leaf"].attrib["d"]
    assert revised["plan"]["trace"] == source
    assert revised["plan"]["traceId"] == original["traceId"]

    # Browser JSON serialization loses the decimal suffix of integral numbers.
    saved = json.loads(json.dumps(revised["plan"]))
    saved["trace"]["mmPerPixel"] = 8
    for field in ("x", "y", "r", "score"):
        saved["trace"]["doors"][0][field] = int(saved["trace"]["doors"][0][field])
    reopened = _post(api, "render", plan=saved)
    assert reopened["plan"] == revised["plan"]
    assert reopened["drawing"]["scene"] == revised["drawing"]["scene"]
    # SVG transforms scale(8.0) and scale(8) are equivalent.
    def normalized(view):
        return view["drawing"]["svg"].replace("scale(8.0)", "scale(8)")

    assert normalized(reopened) == normalized(revised)
    assert _post(api, "plan", plan=saved, command=dict(op="annotate"))["message"]

    response = api.post("/api/export", json={"plan": saved})
    assert response.status_code == 200 and "application/dxf" in response.headers["content-type"]
    doc = ezdxf.read(StringIO(response.content.decode("utf-8")))
    assert doc.units == 4 and not doc.audit().errors
    model = doc.modelspace()
    assert not any("FURN" in e.dxf.layer for e in model)
    dim1, dim2 = model.query("DIMENSION")
    assert [dim1.get_measurement(), dim2.get_measurement()] == pytest.approx([900, 760])
    assert dim1.dxf.text.startswith("D01") and dim2.dxf.text.startswith("D02")
    arc1, arc2 = model.query("ARC")
    assert tuple(arc1.dxf.center) == (2160, 3184, 0)
    assert arc1.dxf.radius == 900
    assert tuple(arc2.dxf.center) == (5144, 1720, 0)
    assert len(model.query("LINE")) == 2
    assert model.query("HATCH") and model.query('LWPOLYLINE[layer=="A-WINDOW"]')


def test_vertical_door_local_chat_and_exact_undo(api, source):
    initial = _post(api, "trace/studio", **source)
    plan = initial["plan"]
    edit = _post(api, "chat", plan=plan, mode="local", message="D02 上移 160 毫米")
    assert edit["command"] == dict(op="move_door", target="D02", delta=-160)
    assert edit["plan"]["doors"][1]["y"] == plan["doors"][1]["y"] - 160
    assert edit["plan"]["doors"][0] == plan["doors"][0]
    reset = _post(api, "plan", plan=edit["plan"], command=dict(op="move_door", target="D02", delta=160))
    assert reset["plan"] == initial["plan"] and reset["drawing"] == initial["drawing"]


@pytest.mark.parametrize("command", [
    dict(op="move_door", target="D01", delta=99999),
    dict(op="move_door", target="D02", delta=-99999),
    dict(op="move_door", target="D01", delta=0),
    dict(op="move_door", target="D99", delta=50),
    dict(op="resize_door", target="D01", width=200),
    dict(op="resize_door", target="D01", width=1700),
    dict(op="rename_room", target="R01", name="书房"),
])
def test_reject_illegal_changes_without_mutation(source, command):
    plan, shape = trace_studio.build(source)
    snapshot = deepcopy(plan)
    with pytest.raises(ValueError):
        trace_studio.edit(plan, shape, command)
    assert plan == snapshot


@pytest.mark.parametrize("field,value", [
    ("mmPerPixel", 0), ("mmPerPixel", .1), ("mmPerPixel", 1000), ("doors", [{}]), ("paths", {}),
])
def test_reject_invalid_trace_before_import(api, source, field, value):
    source[field] = value
    response = api.post("/api/trace/studio", json=source)
    assert response.status_code == 422 and response.json()["detail"]


@pytest.mark.parametrize("endpoint", ["render", "plan", "export"])
def test_reject_tampered_revision_across_endpoints(api, source, endpoint):
    plan = _post(api, "trace/studio", **source)["plan"]
    plan["doors"][0]["right"] += 1
    payload = dict(plan=plan)
    if endpoint == "plan":
        payload["command"] = dict(op="move_door", target="D01", delta=150)
    response = api.post("/api/" + endpoint, json=payload)
    assert response.status_code == 422 and response.json()["detail"]


def test_project_cannot_replace_source_or_drop_doors(source):
    plan, _ = trace_studio.build(source)
    changed = deepcopy(plan)
    changed["trace"]["paths"]["detail"][0][0][0] += 1
    with pytest.raises(ValueError):
        trace_studio.check(changed)
    plan["doors"].pop()
    with pytest.raises(ValueError):
        trace_studio.check(plan)
