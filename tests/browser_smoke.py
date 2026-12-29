"""End-to-end smoke test against the running app. No paid model requests."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright


def check(output: Path, port: int, channel: str | None) -> None:
    errors = []
    with sync_playwright() as pw, TemporaryDirectory() as tmp:
        browser = pw.chromium.launch(channel=channel, args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.set_default_timeout(12_000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/api/chat", lambda route: route.abort())
        page.goto(f"http://127.0.0.1:{port}/")
        page.locator(".home-header").wait_for()
        page.wait_for_selector(".house-ready, .house-poster")
        def dimensions():
            return page.locator(".measure").evaluate_all("""groups => groups.map(g => {
                const txt = g.querySelector('text').getBBox()
                if (txt.y <= 10 || txt.width >= 84) throw Error('Dimension clearance lost')
                return g.getAttribute('transform')
            })""")
        start = dimensions()
        assert len(start) == 2 and all(start)
        page.wait_for_timeout(6300)
        expect(page.locator(".strip button, .strip a, .transport")).to_have_count(0)
        if page.locator(".house-ready").count():
            assert all(a != b for a,b in zip(start, dimensions()))
        page.screenshot(path=output / "home.png")
        page.get_by_role("button", name="2D", exact=True).click()
        expect(page.locator(".house-view")).to_be_hidden()
        expect(page.locator(".preview-flat svg")).to_be_visible()
        page.get_by_role("button", name="3D", exact=True).click()
        expect(page.locator(".house-view")).to_be_visible()
        page.locator(".pin-label").click()
        page.locator(".paper").wait_for()
        expect(page.locator(".rev")).to_have_text("R0")

        def preview():
            page.locator(".paper text[data-target=D03]").first.click()
            page.get_by_text("预览", exact=True).click()
            page.get_by_text("应用修改", exact=True).wait_for()
            expect(page.locator(".export > button")).to_be_disabled()
            expect(page.locator(".previous > *").first).to_have_css("stroke", "rgb(189, 89, 40)")

        preview()
        page.get_by_text("放弃", exact=True).click()
        expect(page.locator(".rev")).to_have_text("R0")
        preview()
        page.wait_for_timeout(350)
        page.screenshot(path=output / "review.png")
        for i in (0, 2, 1):
            page.locator(".views button").nth(i).click()
        page.get_by_text("应用修改", exact=True).click()
        expect(page.locator(".rev")).to_have_text("R1")
        page.get_by_title("图层", exact=True).click()
        for state in ("none", "visible"):
            page.locator(".layerlist").get_by_text("尺寸标注", exact=True).click()
            item = page.locator(".paper [data-layer=dim]").first
            if state == "none":
                expect(item).to_have_css("display", "none")
            else:
                expect(item).not_to_have_css("display", "none")
        page.get_by_title("图层", exact=True).click()
        for index, suffix in enumerate(("dxf", "json")):
            page.locator(".export > button").click()
            with page.expect_download() as dl:
                page.locator(".export-menu button").nth(index).click()
            path = Path(tmp) / ("roundtrip." + suffix)
            dl.value.save_as(path)
            assert path.stat().st_size > 1000
        data = json.loads(path.read_text(encoding="utf8"))
        assert data["revision"] == 1
        door = next(d for d in data["plan"]["doors"] if d["id"] == "D03")
        assert (door["left"], door["width"], door["right"]) == (1100, 900, 1300)
        for title, revision in (("撤销", "R0"), ("重做", "R1")):
            page.get_by_title(title, exact=True).click()
            expect(page.locator(".rev")).to_have_text(revision)
        page.reload()
        page.locator(".paper").wait_for()
        expect(page.locator(".rev")).to_have_text("R1")
        page.locator(".studio-header .file-list").click()
        page.locator("input[type=file]").set_input_files(path)
        expect(page.locator(".rev")).to_have_text("R0")
        page.locator(".paper").wait_for()
        page.wait_for_function("""() => {
            const list = JSON.parse(localStorage.getItem('dietu.v1.projects'))
            return list.length === 2 && list[0].name === 'roundtrip'
        }""")
        plan = page.evaluate("JSON.parse(localStorage.getItem('dietu.v1.projects'))[0].versions[0].plan")
        assert plan == data["plan"]
        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_timeout(300)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.screenshot(path=output / "mobile-studio.png")
        page.locator(".studio-header .brand").click()
        page.wait_for_selector(".home-header")
        page.wait_for_timeout(6300)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.screenshot(path=output / "mobile-home.png")
        browser.close()
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=Path(".runtime/screenshots"))
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--channel", default=None)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    check(args.output, args.port, args.channel)
    print("Browser smoke test passed")
