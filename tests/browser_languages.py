"""Check the localized home and editor on a running server or a Pages build."""
import argparse
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit

from playwright.sync_api import expect, sync_playwright


COPY = {
    "zh": ("zh-CN", "一句话", "赞助商", "书房"),
    "zh-Hant": ("zh-Hant", "一句話", "贊助商", "書房"),
    "en": ("en", "Describe a home", "Sponsors", "Study"),
    "ja": ("ja", "ひと言", "スポンサー", "書斎"),
}
SPONSORS = {"https://linoroute.com/", "https://shop.linoroute.com/"}


def select_language(page, code):
    page.locator(".lang-picker .language").click()
    expect(page.locator(".language-list [data-lang]")).to_have_count(4)
    page.locator(f'.language-list [data-lang="{code}"]').click()
    expect(page.locator("html")).to_have_attribute("lang", COPY[code][0])
    expect(page.locator(".language-list")).to_have_count(0)
    assert page.evaluate("localStorage.getItem('lino-cad.locale')") == code
    assert page.evaluate("new URL(location.href).searchParams.get('lang')") == code


def fits(page, selector):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    controls = page.locator(selector)
    assert controls.count()
    for control in controls.all():
        expect(control).to_be_visible()
        assert control.evaluate("""el => {
          const b = el.getBoundingClientRect()
          return b.left >= -1 && b.right <= innerWidth + 1
        }"""), (selector, control.inner_text())


def sponsors(page, code):
    expect(page.locator("#sponsor-title")).to_have_text(COPY[code][2])
    for selector in (".service-links a", "#linoroute .offer"):
        links = page.locator(selector)
        expect(links).to_have_count(2)
        assert {link.get_attribute("href") for link in links.all()} == SPONSORS
        for link in links.all():
            expect(link).to_have_attribute("target", "_blank")
            assert {"sponsored", "noreferrer", "noopener"} <= set(link.get_attribute("rel").split())
        fits(page, selector)


def repository_link(page):
    github = page.locator(".home-header .repo-link")
    expect(github).to_have_attribute("href", "https://github.com/taorobotics/lino-cad")
    expect(github).to_have_attribute("target", "_blank")
    assert {"noopener", "noreferrer"} <= set(github.get_attribute("rel").split())
    label = github.get_attribute("aria-label")
    assert "GitHub" in label and label == github.get_attribute("title")
    assert github.locator("img").evaluate("img => img.complete && img.naturalWidth > 0 && img.width >= 20")
    expect(page.locator("#site-nav a[download]")).to_have_count(1)
    fits(page, ".home-header .repo-link")
    return label


def skill(page, code):
    url = "https://github.com/taorobotics/lino-cad/tree/main/skills/lino-cad"
    expect(page.locator('.home-header a[href="#skill"]')).to_have_count(1)
    readme = Path(__file__).resolve().parents[1] / ("README.md" if code == "zh" else f"i18n/README.{code}.md")
    section = readme.read_text("utf-8").split('<a name="skill"></a>')[1].split('<a name="start"></a>')[0]
    prompts = re.findall(r"```text\n(.+?)\n```", section, re.S)
    assert len(prompts) == len(set(prompts)) == 4
    assert prompts[0].splitlines()[1] == url and all("Lino CAD Skill" in p for p in prompts[1:])
    assert not any(x in section for x in ("<details>", "$", "Codex", "WorkBuddy", "Cursor", "Claude Code"))
    expect(page.locator("#skill details, #skill a[download]")).to_have_count(0)
    assert page.locator("#skill .skill-prompts p").all_text_contents() == prompts
    for index, title in enumerate(page.locator("#skill .skill-step h3").all_text_contents(), 1):
        assert f"**{index:02}　{title}**" in section
    links = page.locator("#skill .skill-links a").evaluate_all("nodes => nodes.map(a => a.href)")
    assert url in links and any(link.endswith("/downloads/lino-cad-preview.html") for link in links)
    fits(page, "#skill .skill-links a, #skill button, #skill .skill-prompts p")
    buttons = page.locator("#skill .skill-prompts button")
    expect(buttons).to_have_count(4)
    for button, prompt in zip(buttons.all(), prompts, strict=True):
        button.click()
        assert page.evaluate("window.copiedPrompt") == prompt


def preview(page, flat):
    tabs = page.locator(".view-tabs button")
    expect(tabs).to_have_text(["3D", "2D"])
    tabs.nth(int(flat)).click()
    expect(tabs.nth(int(flat))).to_have_attribute("aria-pressed", "true")
    expect(tabs.nth(int(not flat))).to_have_attribute("aria-pressed", "false")
    if flat:
        expect(page.locator(".preview-flat svg [data-layer=wall]").first).to_be_visible()
        expect(page.locator(".preview-flat svg")).to_contain_text(COPY["ja"][3])
    else:
        expect(page.locator(".preview-flat")).to_have_count(0)
        page.locator(".house-ready, .house-poster, .house-still").wait_for()
    expect(page.locator(".strip")).to_be_visible()
    expect(page.locator(".strip button, .strip a, .transport")).to_have_count(0)
    fits(page, ".view-tabs button")


def exercise(browser, url, mobile):
    viewport = {"width": 375, "height": 812} if mobile else {"width": 1440, "height": 900}
    page = browser.new_page(viewport=viewport, is_mobile=mobile, has_touch=mobile,
                            reduced_motion="reduce" if mobile else "no-preference", service_workers="block")
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    origin = urlsplit(url)

    def boundary(route):
        req = route.request
        target = urlsplit(req.url)
        if (target.scheme, target.netloc) != (origin.scheme, origin.netloc):
            return route.abort()
        if target.path.endswith("/api/status"):
            return route.fulfill(json={"enabled": False, "name": "", "device": "none", "loading": False})
        if target.path.endswith("/api/check") or (
            target.path.endswith("/api/chat") and req.post_data_json.get("mode") != "local"
        ):
            errors.append("Unexpected provider request")
            return route.abort()
        route.continue_()

    page.context.route("**/*", boundary)
    # Verify the actual payload without replacing the developer's clipboard.
    page.add_init_script("""Object.defineProperty(navigator, "clipboard", {
        value: {writeText: async text => { window.copiedPrompt = text; }}
    })""")
    page.goto(url)
    prompt = page.locator(".home-input textarea")
    draft = "Keep this draft · 南側 300 mm"
    prompt.fill(draft)
    labels = set()
    for code, (_, heading, _, _) in COPY.items():
        select_language(page, code)
        expect(page.locator(".home h1")).to_contain_text(heading)
        expect(prompt).to_have_value(draft)
        fits(page, ".home-header .language, .home-input .send, .home-input .ref-open")
        labels.add(repository_link(page))
        sponsors(page, code)
        skill(page, code)
    assert len(labels) == len(COPY)

    # Revisit the bare URL so a query parameter cannot mask a broken preference.
    page.goto(url)
    expect(page.locator("html")).to_have_attribute("lang", "ja")
    expect(page.locator(".home h1")).to_contain_text(COPY["ja"][1])
    preview(page, True)
    preview(page, False)
    page.locator(".try button").first.click()
    assert "11.2" in prompt.input_value() and COPY["ja"][3] in prompt.input_value()
    page.locator(".home-input .send").click()
    page.locator(".view-picker button").first.click(timeout=90000)
    expect(page.locator(".paper")).to_be_visible()
    expect(page.locator(".rev")).to_have_text("R0")
    project = """() => {
      const p = JSON.parse(localStorage.getItem('dietu.v1.projects') || '[]')[0]
      return p && [p.id, p.at, p.versions]
    }"""
    page.wait_for_function(project)
    original = page.evaluate(project)
    plan = original[2][0]["plan"]
    assert (plan["width"], plan["depth"], plan["study"]) == (11200, 7600, True)
    editor = page.locator(".composer textarea")
    editor.fill(draft)
    for code in ("en", "zh-Hant", "zh", "ja"):
        select_language(page, code)
        assert page.evaluate("location.hash") == "#studio"
        expect(editor).to_have_value(draft)
        expect(page.locator(".paper")).to_contain_text(COPY[code][3])
        expect(page.locator(".paper [data-target=D03]").first).to_be_visible()
        expect(page.locator(".rev")).to_have_text("R0")
        assert page.evaluate(project) == original
        fits(page, ".studio-header .language, .composer .send, .view-picker button")
    # Reuse the same draft across locales, then verify a real edit and undo.
    select_language(page, "en")
    expect(page.locator(".bubble.assistant p").last).to_contain_text("Drew a 11200 × 7600 mm plan")
    page.locator(".suggestions button").first.click()
    expect(editor).to_have_value("Move Study door 200 mm right")
    select_language(page, "ja")
    expect(editor).to_have_value("書斎のドアを右に 200 mm 移動")
    page.locator(".composer .send").click()
    expect(page.locator(".review")).to_be_visible(timeout=15000)
    select_language(page, "en")
    expect(page.locator(".bubble.assistant p").last).to_contain_text("Study door · 200 mm right")
    page.locator(".review .primary").click()
    expect(page.locator(".rev")).to_have_text("R1")
    def study_door(version):
        return next(door for door in version["plan"]["doors"] if door["id"] == "D03")
    saved = page.evaluate(project)
    assert study_door(saved[2][1])["left"] == study_door(original[2][0])["left"] + 200
    page.get_by_title("Undo", exact=True).click()
    expect(page.locator(".rev")).to_have_text("R0")
    assert not errors, errors
    page.context.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--url", help="Base URL, including any Pages subdirectory")
    parser.add_argument("--channel")
    args = parser.parse_args()
    base = urlsplit(args.url or f"http://127.0.0.1:{args.port}/")
    url = urlunsplit((base.scheme, base.netloc, base.path or "/", "", ""))
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=args.channel, args=["--enable-unsafe-swiftshader"])
        for mobile in (False, True):
            exercise(browser, url, mobile)
            print("Language checks passed:", "mobile" if mobile else "desktop")
        browser.close()
