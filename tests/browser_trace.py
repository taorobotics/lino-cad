"""Run the free trace workflow against localhost using a supplied brochure or PNG.

python tests/browser_trace.py --channel chrome --port 8765 --pdf /path/jiuyue.pdf --output /tmp/trace
The PDF fixture is attachment 22 from Shenzhen's 2022 sales notice, pages 11 and 12.
No source documents are downloaded or copied. Only derived exports go to --output.
"""
import argparse
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from xml.etree import ElementTree

from playwright.sync_api import expect, sync_playwright


# Page, horizontal dimension in millimetres, normalized ends and baseline of its dimension line.
CASES = {
    "B": (11, 9400, 3110/5030, 4460/5030, .792),
    "C": (12, 9200, 3127/5030, 4430.5/5030, .842),
}


def check_exports(page, output, name):
    for label, ext in (("导出 DXF", "dxf"), ("SVG", "svg"), ("JSON", "json")):
        with page.expect_download() as event:
            page.get_by_role("button", name=label, exact=True).click()
        target = output / f"{name}.{ext}"
        assert event.value.suggested_filename.endswith("." + ext)
        event.value.save_as(target)
        assert target.stat().st_size
    drawing = json.loads((output / f"{name}.json").read_bytes())
    assert any(drawing["paths"].values()) or drawing["doors"]
    svg = ElementTree.parse(output / f"{name}.svg").getroot()
    assert {g.get("data-layer") for g in svg} == set(drawing["paths"])
    lines = (output / f"{name}.dxf").read_bytes().splitlines()
    assert lines[-1].strip() == b"EOF" and b"ENTITIES" in lines
    assert lines.count(b"ARC") == len(drawing["doors"])
    return drawing


def trace(page, output, name):
    number = 1
    if name in CASES:
        number, mm, left, right, y = CASES[name]
        field = page.get_by_label("PDF 页码")
        field.fill(str(number))
        with page.expect_response(f"**/api/trace/preview?page={number}") as event:
            field.press("Enter")
        assert event.value.ok
        expect(page.locator(".tr-status")).to_have_count(0)
        expect(field).to_have_value(str(number))
        page.get_by_title("水平两点校准").click()
        box = page.locator(".tr-paper").bounding_box()
        for x in (left, right):
            page.mouse.click(box["x"] + x * box["width"], box["y"] + y * box["height"])
        page.locator(".tr-field input").fill(str(mm))

    with page.expect_response("**/api/trace/run?*") as event:
        page.get_by_role("button", name="免费识别", exact=True).click()
    response = event.value
    assert response.ok, response.status
    params = parse_qs(urlsplit(response.url).query)
    assert params["page"] == [str(number)]
    expect(page.locator(".tr-options")).to_contain_text("免费识别")
    if name in CASES:
        assert abs(float(params["span"][0]) - (right - left)) < .002
        assert params["mm"] == [str(mm)]

    expect(page.locator(".tr-sheet")).to_have_count(2)
    page.get_by_role("button", name="叠图", exact=True).click()
    expect(page.locator(".tr-sheet")).to_have_count(1)
    page.get_by_label("原图不透明度").fill("63")
    expect(page.locator('.tr-paper img[alt="原图"]')).to_have_css("opacity", "0.63")
    wall = page.locator('.tr-layers [data-id="wall"]')
    wall.click()
    expect(wall).to_have_attribute("aria-pressed", "false")
    wall.click()
    expect(wall).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="并排", exact=True).click()
    expect(page.locator(".tr-sheet")).to_have_count(2)
    page.locator(".tr-paper img").evaluate_all("imgs => Promise.all(imgs.map(i => i.decode()))")
    drawing = check_exports(page, output, name)
    if name in CASES:
        assert drawing["mmPerPixel"] > 0 and len(drawing["doors"]) == 5
    else:
        assert not drawing["mmPerPixel"]
    print(name, len(drawing["doors"]), "doors, SVG/DXF/JSON OK", flush=True)


def check_studio(page, name):
    index, amount = (0, 300) if name == "B" else (1, 500)
    target = f"D{index + 1:02d}"
    with page.expect_response("**/api/trace/studio") as request:
        page.get_by_role("button", name="进入 3D 工作台").click()
    assert request.value.ok
    initial = request.value.json()
    assert initial["plan"]["kind"] == "trace"
    assert len(initial["drawing"]["scene"]["floor"]) > 8
    expect(page.locator(".stage canvas")).to_be_visible(timeout=10000)
    expect(page.locator(".paper text[data-layer=text]")).to_have_count(5)
    page.get_by_title("重播建造").click()
    page.get_by_title("跳至完成").click()
    expect(page.locator(".model-panel")).to_have_attribute("data-playback", "done")
    fitted = initial["drawing"]["scene"]["furniture"]
    assert any(item["kind"] == "bed" for item in fitted)
    symbols = page.locator(".paper g[data-layer=furniture]")
    expect(symbols).to_have_count(len(fitted))
    switch = page.locator(".model-panel").get_by_role("button", name="家具示意", exact=True)
    expect(switch).to_have_attribute("aria-pressed", "true")
    stage = page.locator(".stage")
    furnished = stage.screenshot()
    switch.click()
    expect(symbols.first).to_be_hidden()
    expect(switch).to_have_attribute("aria-pressed", "false")
    assert furnished != stage.screenshot()
    page.get_by_title("图层", exact=True).click()
    page.locator(".layerlist").get_by_text("家具示意").click()
    expect(symbols.first).to_be_visible()
    expect(switch).to_have_attribute("aria-pressed", "true")
    page.get_by_title("图层", exact=True).click()
    print(name, [item["kind"] for item in fitted], "2D/3D toggles OK", flush=True)
    leaf = page.locator(f'.paper [data-id="{target}-leaf"]').first
    before = leaf.get_attribute("d")
    page.locator(".composer textarea").fill(f"{target} 向左移动 {amount} 毫米")
    with page.expect_response("**/api/chat") as request:
        page.get_by_role("button", name="发送", exact=True).click()
    assert request.value.ok
    updated = request.value.json()
    assert updated["command"] == {"op": "move_door", "target": target, "delta": -amount}
    old, new = (r["plan"]["doors"][index] for r in (initial, updated))
    assert old["width"] == new["width"] and round(old["x"] - new["x"]) == amount
    expect(leaf).not_to_have_attribute("d", before)
    expect(symbols).to_have_count(len(updated["drawing"]["scene"]["furniture"]))
    expect(page.locator(".paper .previous [data-layer=furniture]")).to_have_count(0)
    expect(page.locator(f'.room-tags [data-tag="{target}"]')).to_contain_text(f"-{amount} mm")
    page.get_by_role("button", name="应用修改").click()
    expect(page.locator(".rev")).to_have_text("R1")
    page.get_by_title("撤销", exact=True).click()
    expect(leaf).to_have_attribute("d", before)
    page.get_by_title("重做", exact=True).click()
    expect(leaf).not_to_have_attribute("d", before)
    moved = leaf.get_attribute("d")
    expect(page.locator(".rev")).to_have_text("R1")
    page.reload()
    expect(page.locator(".rev")).to_have_text("R1")
    expect(leaf).to_have_attribute("d", moved)
    page.get_by_title("撤销", exact=True).click()
    expect(leaf).to_have_attribute("d", before)
    print(name, "studio, 3D replay, linked edit, undo/redo, reload OK", flush=True)


def run(args):
    output = args.output.resolve()
    root = Path(__file__).resolve().parents[1]
    if any(output.is_relative_to(root / folder) for folder in ("public", "dist")):
        raise ValueError("Use a private output directory outside the web roots.")
    output.mkdir(parents=True, exist_ok=True)
    url = f"http://127.0.0.1:{args.port}/"
    errors = []

    def guard(route):
        request = route.request
        parsed = urlsplit(request.url)
        if not request.url.startswith(url) or parsed.path == "/api/check" or (
            parsed.path == "/api/chat" and request.post_data_json.get("mode") != "local"
        ) or (
            parsed.path == "/api/trace/run" and parse_qs(parsed.query).get("ai") != ["0"]
        ):
            errors.append("Blocked non-local or AI request")
            return route.abort()
        route.continue_()

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=args.channel, args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        page.set_default_timeout(30000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", guard)
        for source, names in [(args.pdf, CASES), (args.png, ["PNG"])]:
            if source is None:
                continue
            for name in names:
                page.goto(url)
                page.locator(".ref-open").click()
                with page.expect_response("**/api/trace/preview?page=1") as event:
                    page.locator(".reference input[type=file]").set_input_files(source.resolve())
                assert event.value.ok
                trace(page, output, name)
                if name in CASES:
                    check_studio(page, name)
        browser.close()
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--channel")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--pdf", type=Path, help="Local Jiuyue brochure with B/C on pages 11/12")
    parser.add_argument("--png", type=Path, help="Any PNG floor plan with clear linework")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if not args.pdf and not args.png:
        parser.error("Provide --pdf and/or --png")
    run(args)
