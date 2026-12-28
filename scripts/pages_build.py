"""Finish the static site using the same drawing code as the native server."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
from zipfile import ZIP_DEFLATED, ZipFile

from package_source import ROOT, CODE, SOURCE

sys.path.insert(0, str(ROOT))
from backend.geometry import create_plan, drawing


SITE = ROOT / "dist-pages"
ENGINE = SITE / "engine"


def drawings():
    dest = SITE / "previews"
    dest.mkdir(exist_ok=True)
    for layout in [(11200, 7600, 1, 1, True), (12000, 8000, 2, 1, True), (13800, 9300, 3, 2, False)]:
        image = drawing(create_plan(*layout))
        preview = {key: image[key] for key in ("svg", "viewBox")}
        (dest / f"{layout[0]}.json").write_text(json.dumps(preview, ensure_ascii=False), encoding="utf-8")


def backend():
    ENGINE.mkdir(exist_ok=True)
    with ZipFile(ENGINE / "backend.zip", "w", compression=ZIP_DEFLATED) as z:
        for name in CODE:
            if name.startswith("backend/") and name != "backend/main.py":
                z.write(ROOT / name, name)
    shutil.copyfile(ROOT / "LICENSE", SITE / "LICENSE")
    shutil.copyfile(ROOT / "node_modules/pdfjs-dist/LICENSE", ENGINE / "PDFJS-LICENSE.txt")
    with (SITE / "THIRD_PARTY_NOTICES.txt").open("a", encoding="utf-8") as file:
        file.write("\nPDF.js (Apache-2.0) — engine/PDFJS-LICENSE.txt\n"
                   "Pyodide 0.29.3 (MPL-2.0) — engine/LICENSE\n"
                   "Source available at https://github.com/pyodide/pyodide/tree/0.29.3\n"
                   "Python dependencies include their license files in engine/*.whl and engine/dxf.zip.\n")


if __name__ == "__main__":
    # Only the current release belongs in the site, even when built in an older checkout.
    for file in (SITE / "downloads").glob("LinoCAD-source-v*.zip"):
        if file.name != SOURCE:
            file.unlink()
    drawings()
    backend()
    for script in ("pages_runtime.py", "pages_dxf.py"):
        subprocess.run([sys.executable, ROOT / "scripts" / script, ENGINE], check=True)
