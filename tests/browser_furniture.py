"""Drag synchronized furniture in two supplied, calibrated Jiuyue projects.

python tests/browser_furniture.py --channel chrome --cases /path/to/cases
Provide LinoCAD-B-R0.json and LinoCAD-C-R0.json. No upstream service required.
"""
import argparse
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def center(node):
    box = node.bounding_box()
    assert box
    return (box["x"] + box["width"]/2, box["y"] + box["height"]/2)


def run(page, cases, root):
    def btn(name):
        return page.get_by_role("button", name=name, exact=True)

    for k, target in [("B", "F02"), ("C", "F13")]:
        page.goto(root)
        btn("我的图纸").click()
        with page.expect_response("**/api/render") as opening:
            page.locator('input[accept^=".json"]').set_input_files(cases / f"LinoCAD-{k}-R0.json")
        initial = opening.value.json()["plan"]
        expect(page.locator(".model-panel")).to_have_attribute("data-playback", "done", timeout=12000)
        page.locator(".stage canvas").wait_for()
        paper = page.locator(f'.paper rect.fit-hit[data-target="{target}"]')
        model = page.locator(f'.model-panel [data-furniture-id="{target}"]')
        expect(model).to_be_visible()
        index = next(i for i, f in enumerate(initial["furniture"]) if f["id"] == target)
        ink = page.locator(f'.paper g[data-id="fit-{index}"]')
        rendered = center(ink)
        src = paper if k == "B" else model
        x, y = center(src)
        a, b = center(paper), center(model)
        # Pick the object in the actual WebGL canvas or SVG, without calling JS handlers.
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + (22 if k == "B" else -14), y, steps=8)
        expect(page.locator(".fit-inspector")).to_contain_text(target)
        page.wait_for_timeout(200)
        assert abs(center(paper)[0] - a[0]) >= 6, "plan did not follow the drag"
        assert abs(center(ink)[0] - rendered[0]) >= 6, "SVG did not follow the drag"
        assert abs(center(model)[0] - b[0]) >= 6, "model did not follow the drag"
        with page.expect_response("**/api/plan") as motion:
            page.mouse.up()
        assert motion.value.ok, motion.value.text()[:160]
        update = motion.value.json()
        assert update["command"]["target"] == target and update["command"]["op"] == "move_furniture"
        changed = update["plan"]
        assert [p["id"] for p, q in zip(initial["furniture"], changed["furniture"]) if p != q] == [target]
        assert initial["doors"] == changed["doors"]
        expect(page.locator(".paper .fit-before")).to_be_visible()
        btn("原图").click()
        expect(page.locator(".paper .fit-before")).not_to_be_visible()
        btn("改后").click()
        btn("应用修改").click()
        expect(page.locator(".rev")).to_have_text("R1")
        page.get_by_title("撤销", exact=True).click()
        expect(page.locator(".rev")).to_have_text("R0")
        assert abs(center(paper)[0] - a[0]) < .01
        page.get_by_title("重做", exact=True).click()
        expect(page.locator(".rev")).to_have_text("R1")
        with page.expect_response("**/api/render") as reload:
            page.reload()
        assert reload.value.json()["plan"] == changed
        expect(page.locator(".rev")).to_have_text("R1")
        # A bad drop must snap back. The prior revision stays exportable.
        x, y = center(paper)
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + 25, y, steps=5)
        page.keyboard.press("Escape")
        page.mouse.up()
        expect(page.locator(".review")).not_to_be_visible()
        assert abs(center(paper)[0] - x) < .01
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x - 180, y, steps=5)
        with page.expect_response("**/api/plan") as invalid:
            page.mouse.up()
        assert invalid.value.status == 422
        expect(page.locator(".rev")).to_have_text("R1")
        expect(page.locator(".fit-inspector")).to_be_visible()
        expect(page.locator(".export > button")).to_be_enabled()
        assert abs(center(paper)[0] - x) < .01
        page.locator(".paper .fit-hit[data-kind=sofa]").click()
        btn("调头 180°").click()
        btn("放弃").click()
        expect(page.locator(".rev")).to_have_text("R1")
        print(k, update["command"], "live 2D+3D, apply/undo/redo, reopen, reject, cancel OK", flush=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--cases", type=Path, required=True)
    cli.add_argument("--port", type=int, default=8765)
    cli.add_argument("--channel")
    args = cli.parse_args()
    root = f"http://127.0.0.1:{args.port}/"
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel=args.channel, args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width": 1670, "height": 960}, reduced_motion="reduce")
        page.set_default_timeout(10000)
        page.route("**/*", lambda r: r.continue_() if r.request.url.startswith(root)
                   and not r.request.url.endswith("/api/chat") else r.abort())
        page.on("pageerror", lambda error: errors.append(str(error)))
        run(page, args.cases.resolve(), root)
        browser.close()
    assert not errors, errors
