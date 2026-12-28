"""Check reference workflow and session-only credentials. No paid model requests."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def run(port, channel, output, reference):
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=channel, args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width":1440,"height":900}, reduced_motion="reduce")
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        token = "only-a-test-credential"
        checks = []

        def boundary(route):
            req = route.request
            auth = req.headers.get("authorization")
            if req.url.endswith(("/chat", "/check")):
                checks.append((req.url.split("/")[-1], req.headers.get("x-lino-provider"), auth==f"Bearer {token}"))
                if req.url.endswith("/check"):
                    route.fulfill(json={"listed": True})
                else:
                    assert req.post_data_json["mode"] == "ai"
                    route.fulfill(json={"message":"测试通道", "command":{"op":"reply","text":"测试通道"}})
            else:
                if auth:
                    errors.append("Unexpected credential forwarding")
                route.continue_()

        page.route("**/api/**", boundary)
        page.goto(f"http://127.0.0.1:{port}/")
        def snap(name):
            page.wait_for_timeout(450)
            page.screenshot(path=output / (name+".png"))

        def button(s):
            return page.get_by_role("button",name=s,exact=True)

        def sponsor_links():
            for selector in ('.service-links', '#linoroute'):
                links = page.locator(selector + ' a')
                expect(links).to_have_count(2)
                for href in ('https://linoroute.com/', 'https://shop.linoroute.com/'):
                    link = page.locator(f'{selector} a[href="{href}"]')
                    expect(link).to_be_visible()
                    expect(link).to_have_attribute('target', '_blank')
                    assert {'sponsored','noopener','noreferrer'} <= set(link.get_attribute('rel').split())
                    assert link.evaluate("""a => {
                        const box = a.getBoundingClientRect()
                        return box.left >= 0 && box.right <= innerWidth
                    }""")

        page.locator(".home-input").wait_for()
        sponsor_links()
        snap("home")
        expect(page.locator(".choose")).to_contain_text("规则模式")
        button("接入自己的 API").click()
        snap("settings")
        expect(page.locator("#api-model")).to_have_value("deepseek-v4.1-flash")
        page.locator("#api-key").fill(token)
        button("检测连接").click()
        page.locator(".key-success").wait_for()
        page.locator(".providers button").last.click()
        expect(page.locator("#api-key")).to_have_value("")
        page.locator(".providers button").first.click()
        page.locator("#api-key").fill(token)
        button("本页使用").click()
        expect(page.locator(".choose")).to_contain_text("LinoRouteAPI")
        page.locator(".home-input .send").click()
        page.get_by_text("测试通道", exact=True).wait_for()
        assert checks == [("check","linoroute",True), ("chat","linoroute",True)]
        page.get_by_text("使用示例",exact=True).click()
        page.locator(".paper").wait_for(state="attached")
        assert token not in page.evaluate("JSON.stringify([localStorage,sessionStorage])")
        page.reload()
        expect(page.locator(".choose")).to_contain_text("规则模式")
        page.locator(".studio-header .brand").click()
        page.locator(".ref-open").click()
        snap("reference")
        page.locator('.reference input[type=file]').set_input_files(reference)
        button("免费生成").wait_for()
        snap("measure")
        width, depth = [int(box.input_value()) for box in page.locator(".reference .pair input").all()[:2]]
        button("免费生成").click()
        page.locator(".stage canvas").wait_for()
        expect(page.locator(".studio-foot")).to_contain_text(f"{width} × {depth}")
        snap("reference-render")
        page.locator(".studio-header .brand").click()
        page.locator(".ref-open").click()
        page.locator(".study-list button").last.click()
        expect(page.locator(".reference .pair input").first).to_have_value("9200")
        button("免费生成").click()
        page.locator(".stage canvas").wait_for()
        expect(page.locator(".studio-foot")).to_contain_text("9200 × 8600")
        snap("jiuyue")
        page.locator(".paper text[data-target=D02]").first.click()
        button("预览").click()
        button("应用修改").wait_for()
        snap("edit")
        button("放弃").click()
        page.locator(".studio-header .brand").click()
        page.set_viewport_size({"width":390,"height":844})
        sponsor_links()
        snap("mobile-home")
        button("接入自己的 API").click()
        snap("mobile-key")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.goto(f"http://127.0.0.1:{port}/#linoroute")
        page.reload()
        expect(page.locator('#linoroute')).to_be_in_viewport()
        page.wait_for_function("Array.from(document.querySelectorAll('.offer img')).every(i => i.naturalWidth > 0)")
        assert not errors, errors
        browser.close()


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--channel", default=None)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--output",type=Path,default=Path(".runtime/access"))
    parser.add_argument("--reference",type=Path,default=Path("output/v3/LinoCAD-Jiuyue-B-R0.dxf"))
    args=parser.parse_args()
    run(args.port,args.channel,args.output,args.reference)
    print("Reference and API controls passed")
