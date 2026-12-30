"""Assemble only the release files. Does not access the user's API configuration."""
import argparse
import shutil
import re
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent.parent
SKILL = ROOT / "skills" / "lino-cad"
SKILL_ZIP = "lino-cad-skill.zip"
SKILL_PREVIEW = "lino-cad-preview.html"
# The installer copies only the skill directory. Keep its standalone engine
# identical to the one that generates and checks plans in the workbench.
SHARED = {
    "LICENSE": "LICENSE",
    "scripts/engine/geometry.py": "backend/geometry.py",
    "scripts/engine/drawing_primitives.py": "backend/drawing_primitives.py",
}
SKILL_FILES = (
    *SHARED, "SKILL.md", "agents/openai.yaml", "requirements.txt",
    "assets/preview.html", "scripts/lino.py", "scripts/raster.py", "scripts/engine/__init__.py",
)


def sync_skill(write=False):
    for target, source in SHARED.items():
        original, copy = ROOT / source, SKILL / target
        if write:
            copy.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(original, copy)
        if not copy.is_file() or copy.read_text("utf-8") != original.read_text("utf-8"):
            raise ValueError(f"{target} is stale. Run python scripts/package_source.py --sync-skill")


LOCALES = ("zh", "zh-Hant", "en", "ja")
AUTHOR_FILES = ("links.js", "wechat-official.png", "wechat.jpg", "wechat-backup.jpg", "wechat-pay.png", "alipay.jpg")
CODE = (
    *(f"skills/lino-cad/{path}" for path in SKILL_FILES),
    "tests/test_skill.py", "web/SkillSection.tsx",
    *(f"i18n/README.{lang}.md" for lang in LOCALES if lang != "zh"),
    *(f".github/readme/{part}-{lang}.svg" for lang in LOCALES for part in ("open", "studio", "api", "plans")),
    *(f".github/readme/home-{lang}.png" for lang in LOCALES),
    *(f"public/qrcodes/{file}" for file in AUTHOR_FILES),
    ".github/readme/house-build.gif",
    *(f".github/readme/studio-{action}-{lang}.gif" for lang in LOCALES for action in ("ai", "drag")),
    "web/i18n.ts", "web/LanguagePicker.tsx", "web/language.css", "web/homeText.ts", "web/home.css",
    "web/studioLabels.ts", "web/dialog-locales.css", "web/traceLabels.ts", "tests/browser_languages.py",
    "public/linoroute/linoroute-gateway.svg", "public/linoroute/linoroute-membership.svg",
    ".gitattributes", ".github/workflows/pages.yml", "scripts/pages_runtime.py", "scripts/pages_build.py",
    "scripts/pages_dxf.py", "backend/pages.py", "backend/commands.py",
    "web/pages.ts", "web/pages.worker.ts", "web/pagesPdf.ts",
    "README.md", "start.cmd", "index.html", ".env.example", ".gitignore", "requirements.txt",
    "package.json", "package-lock.json", "tsconfig.json", "vite.config.ts", "scripts/start.ps1",
    "scripts/package_source.py", "public/logo.svg", "public/github.svg", "public/house/a01.webp",
    "LICENSE", "Dockerfile", ".dockerignore", "compose.yaml", "public/THIRD_PARTY_NOTICES.txt",
    "docs/v3/DEPLOY.md", "docs/v3/CASES.md", "docs/v3/home.png", "docs/v3/jiuyue.png",
    "docs/v3/edit.png", "docs/v3/measure.png", "docs/v3/settings.png",
    *(f"docs/v3/settings-{lang}.png" for lang in LOCALES if lang != "zh"),
    "backend/__init__.py", "backend/ai.py", "backend/main.py", "backend/geometry.py", "backend/providers.json",
    "backend/drawing_primitives.py", "backend/reference.py", "backend/local_intent.py",
    "backend/trace.py", "backend/trace_ai.py", "backend/trace_doors.py",
    "backend/trace_input.py", "backend/trace_export.py", "backend/trace_lines.py",
    "backend/trace_structure.py", "backend/trace_studio.py", "web/traceModel.ts", "web/traceFurniture.ts",
    "tests/test_trace_structure.py", "tests/test_trace_studio.py", "tests/test_trace_intent.py",
    "backend/trace_furniture.py", "backend/furniture_symbols.py",
    "tests/test_trace_furniture.py", "tests/test_furniture_symbols.py",
    "backend/furniture_edit.py", "tests/browser_furniture.py",
    "tests/test_furniture_edit.py", "tests/test_furniture_intent.py",
    "tests/browser_trace.py", "tests/test_trace.py", "tests/test_trace_ai.py",
    "tests/test_trace_doors.py", "tests/test_trace_export.py",
    "web/Trace.tsx", "web/trace.css", "web/houseMeasures.ts",
    "tests/browser_scene.py", "tests/browser_smoke.py", "tests/browser_access.py",
    "tests/test_api.py", "tests/test_byok.py", "tests/test_geometry.py", "tests/test_reference.py",
    "tests/test_scene.py", "tests/test_local_intent.py",
    "web/Canvas.tsx", "web/Controls.tsx", "web/Connect.tsx", "web/core.ts", "web/Home.tsx",
    "web/house.css", "web/House.tsx", "web/houseModel.ts", "web/houseScene.ts", "web/main.tsx",
    "web/model.css", "web/ModelPanel.tsx", "web/planFurniture.ts", "web/planModel.ts",
    "web/planScene.ts", "web/Reference.tsx", "web/access.css", "web/shared.tsx",
    "web/studio.css", "web/Studio.tsx", "web/styles.css",
)
EXAMPLES = tuple(f"output/v3/LinoCAD-{name}-R{i}.{ext}"
                 for name in ("Jiuyue-B", "Jiuyue-C", "DXF") for i in (0, 1) for ext in ("json", "dxf"))
SOURCE = "LinoCAD-source-v0.7.zip"
COMPILED = (
    *(f"dist/qrcodes/{file}" for file in AUTHOR_FILES),
    "dist/linoroute/linoroute-gateway.svg", "dist/linoroute/linoroute-membership.svg",
    "dist/index.html", "dist/logo.svg", "dist/github.svg", "dist/house/a01.webp", "dist/assets/*.js", "dist/assets/*.css",
    "dist/THIRD_PARTY_NOTICES.txt", "dist/downloads/" + SOURCE, "dist/downloads/" + SKILL_ZIP,
    "dist/downloads/" + SKILL_PREVIEW,
)


def build(filename, patterns, *, base=ROOT, prefix="LinoCAD"):
    paths = []
    for pattern in patterns:
        matched = sorted(base.glob(pattern))
        if not matched:
            raise FileNotFoundError(pattern)
        for file in matched:
            if not file.is_file() or file.resolve() != file or not file.resolve().is_relative_to(ROOT):
                raise ValueError(f"Unexpected release item {file.name}")
            data = file.read_bytes()
            if re.search(rb"sk-[a-zA-Z0-9_-]{24,}", data):
                raise ValueError(f"Possible API credential in {file.name}")
            if file.name == ".env.example" and re.search(rb"DEEPSEEK_API_KEY=[^\r\n]+", data):
                raise ValueError("Use an empty key in .env.example")
            paths.append(file)
    dest = ROOT / "output" / filename
    dest.parent.mkdir(exist_ok=True)
    with ZipFile(dest, "w", compression=ZIP_DEFLATED, compresslevel=8) as archive:
        for file in paths:
            archive.write(file, f"{prefix}/" + file.relative_to(base).as_posix())
    with ZipFile(dest) as archive:
        if archive.testzip() is not None or len(set(archive.namelist())) != len(paths):
            raise ValueError("Release archive verification failed")
    print(f"{dest.name}: {len(paths)} files, {dest.stat().st_size:,} bytes")


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--source", action="store_true", help="Build only the open source download")
    cli.add_argument("--sync-skill", action="store_true", help="Update the bundled drawing engine and exit")
    args = cli.parse_args()
    sync_skill(write=args.sync_skill)
    if args.sync_skill:
        raise SystemExit(0)
    build(SKILL_ZIP, SKILL_FILES, base=SKILL, prefix=SKILL.name)
    build(SOURCE, CODE + EXAMPLES)
    # Show the result of the installation page's sample prompt. This preview
    # uses only the standard library, even in the minimal Docker build stage.
    sys.path.insert(0, str(SKILL / "scripts"))
    from lino import cad, preview_html
    plan = cad.create_plan(12000, 9000, 3, 2, False)
    (ROOT / "output" / SKILL_PREVIEW).write_text(preview_html(plan, cad.drawing(plan)), "utf-8")
    for folder in ("public", "dist"):
        root = ROOT / folder
        if root.is_dir():
            (root / "downloads").mkdir(exist_ok=True)
            for item in (SOURCE, SKILL_ZIP, SKILL_PREVIEW):
                shutil.copyfile(ROOT / "output" / item, root / "downloads" / item)
    if not args.source:
        build("LinoCAD-v0.7.zip", CODE + EXAMPLES + COMPILED)
        build("LinoCAD-cases-v0.7.zip", EXAMPLES + ("docs/v3/CASES.md", "docs/v3/jiuyue.png",
              "docs/v3/edit.png", "docs/v3/measure.png", "LICENSE"))
