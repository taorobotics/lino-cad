"""Check reference workflow and session-only credentials. No paid model requests."""
import argparse
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


PRESETS = json.loads((Path(__file__).resolve().parents[1] / "backend/providers.json").read_text("utf-8"))
TOKEN_PREFIX = "fake-ui-only-"


def run(port, channel, output, reference):
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=channel, args=["--enable-unsafe-swiftshader"])
        page = browser.new_page(viewport={"width":1440,"height":900}, reduced_motion="reduce")
        page.set_default_timeout(12000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        origin = f"http://127.0.0.1:{port}"
        checks = []
        expected = []
        status = {"enabled": False, "name": "", "device": "none", "loading": False}

        def boundary(route):
            req = route.request
            url = urlsplit(req.url)
            if not req.url.startswith(origin + "/"):
                errors.append("Unexpected external request")
                return route.abort()
            if TOKEN_PREFIX in req.url or TOKEN_PREFIX.encode() in (req.post_data_buffer or b""):
                errors.append("Test credential leaked into URL or body")
                return route.abort()
            auth = req.headers.get("authorization")
            provider = req.headers.get("x-lino-provider")
            model = req.headers.get("x-lino-model")
            base = req.headers.get("x-lino-base-url")
            if base != (status.get("customBaseUrl") if provider == "custom" else None):
                errors.append("Incorrect custom endpoint header")
            if url.path in ("/api/chat", "/api/check"):
                action = url.path.split("/")[-1]
                checks.append((action, provider, model, auth == f"Bearer {TOKEN_PREFIX}{provider}"))
                if req.method != "POST" or url.query:
                    errors.append("Unexpected provider request format")
                if action == "check":
                    return route.fulfill(json={"listed": True})
                if req.post_data_json["mode"] != "ai":
                    errors.append("Expected AI mode after applying a preset")
                message = f"测试通道 {provider}"
                return route.fulfill(json={"message": message, "command": {"op": "reply", "text": message}})
            if auth or provider or model:
                errors.append("Unexpected credential forwarding")
                return route.abort()
            if url.path == "/api/status":
                return route.fulfill(json=status)
            if url.path.startswith("/api/") and url.path not in ("/api/plan", "/api/render", "/api/reference"):
                errors.append("Unexpected API path: " + url.path)
                return route.abort()
            route.continue_()

        page.context.route("**/*", boundary)
        page.goto(origin + "/?lang=zh")
        def snap(name):
            page.wait_for_timeout(450)
            page.screenshot(path=output / (name+".png"))

        def button(s):
            return page.get_by_role("button",name=s,exact=True)

        def preset(name):
            return page.locator(f'.providers button[data-provider="{name}"]')

        key = page.locator("#api-key")
        model = page.locator("#api-model")
        success = page.locator(".key-success")

        def select_provider(name):
            preset(name).click()
            expect(preset(name)).to_have_attribute("aria-pressed", "true")
            expect(key).to_have_value("")
            expect(key).to_have_attribute("type", "password")
            expect(success).to_be_hidden()
            expect(button("本页使用")).to_be_disabled()
            expect(button("检测连接")).to_be_disabled()
            if name == "custom":
                expect(page.locator("#api-base-url")).to_be_hidden()
                expect(page.locator(".connection")).to_contain_text(re.compile("配置|管理员|未启用|LINO_"))
                expect(key).to_be_disabled()
            else:
                expect(key).to_be_enabled()
                expect(model).to_have_value(PRESETS[name]["models"][0])

        def check_provider(name, model_id):
            key.fill(TOKEN_PREFIX + name)
            button("检测连接").click()
            expect(success).to_be_visible()
            expected.append(("check", name, model_id, True))
            assert checks == expected

        def expect_chat(name, model_id):
            page.get_by_text(f"测试通道 {name}", exact=True).wait_for()
            expected.append(("chat", name, model_id, True))
            assert checks == expected

        def check_storage():
            assert TOKEN_PREFIX not in page.evaluate("JSON.stringify([localStorage, sessionStorage])")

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
        expect(preset("linoroute")).to_have_attribute("aria-pressed", "true")
        expect(preset("linoroute")).to_contain_text("推荐")
        expect(model).to_have_value("deepseek-v4.1-flash")
        expect(page.locator(".providers button[data-provider]")).to_have_count(len(PRESETS) + 1)
        for name, config in PRESETS.items():
            select_provider(name)
            check_provider(name, config["models"][0])
        select_provider("custom")
        check_storage()

        select_provider("linoroute")
        key.fill(TOKEN_PREFIX + "linoroute")
        button("本页使用").click()
        expect(page.locator(".choose")).to_contain_text("LinoRoute")
        page.locator(".home-input .send").click()
        expect_chat("linoroute", PRESETS["linoroute"]["models"][0])

        # Switch an already active session from the studio, including an
        # explicit model override. Both calls must carry only the new key.
        page.locator(".studio-header .api-tool").click()
        expect(preset("linoroute")).to_have_attribute("aria-pressed", "true")
        expect(key).to_have_value(TOKEN_PREFIX + "linoroute")
        select_provider("openai")
        override = PRESETS["openai"]["models"][1]
        model.fill(override)
        check_provider("openai", override)
        button("本页使用").click()
        expect(page.locator(".choose")).to_contain_text(re.compile("OpenAI|" + re.escape(override), re.I))
        page.locator(".composer textarea").fill("检查服务商切换")
        page.locator(".composer .send").click()
        expect_chat("openai", override)
        check_storage()
        page.get_by_text("使用示例",exact=True).click()
        page.locator(".paper").wait_for(state="attached")
        check_storage()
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
        expect(preset("linoroute")).to_have_attribute("aria-pressed", "true")
        select_provider("openai")
        key.fill(TOKEN_PREFIX + "openai")
        select_provider("custom")
        select_provider("linoroute")
        assert page.locator(".connection").evaluate("form => form.scrollWidth <= form.clientWidth + 1")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.goto(f"http://127.0.0.1:{port}/#linoroute")
        page.reload()
        expect(page.locator('#linoroute')).to_be_in_viewport()
        page.wait_for_function("Array.from(document.querySelectorAll('.offer img')).every(i => i.naturalWidth > 0)")
        # A custom server destination must be displayed and acknowledged, never editable.
        status["customBaseUrl"] = "https://gateway.example.org/v1"
        page.goto(origin + "/?lang=zh")
        button("接入自己的 API").click()
        preset("custom").click()
        base = page.locator("#api-base-url")
        expect(base).to_have_value(status["customBaseUrl"])
        expect(base).not_to_be_editable()
        model.fill("vendor/model")
        check_provider("custom", "vendor/model")
        select_provider("deepseek")
        check_storage()
        assert checks == expected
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
