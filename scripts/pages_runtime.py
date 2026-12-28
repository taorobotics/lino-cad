"""Stage the pinned Pyodide runtime and verified browser wheels for Pages."""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
from http.client import HTTPException
import json
from pathlib import Path
import re
import shutil
import tempfile
import time
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
NPM = ROOT / "node_modules" / "pyodide"
CACHE = ROOT / ".runtime" / "pages" / "engine"
VERSION = "0.29.3"
CDN = f"https://cdn.jsdelivr.net/pyodide/v{VERSION}/full/"
LOCK_SHA256 = "3256ffc76388de0e37f4b34d42ab484268d1afc675179ff97b2a5bb14f84ccac"
RUNTIME = ("pyodide.js", "pyodide.mjs", "pyodide.asm.js", "pyodide.asm.wasm",
           "python_stdlib.zip", "pyodide-lock.json")
PACKAGES = ("numpy", "opencv-python", "pillow", "typing-extensions", "pydantic")
# The published npm package declares MPL-2.0 but omits the license file.
MPL = ("LICENSE", "https://www.mozilla.org/media/MPL/2.0/index.815ca599c9df.txt",
       "fab3dd6bdab226f1c08630b1dd917e11fcb4ec5e1e020e2c16f83a0a13863e85")


def verified(path: Path, digest: str) -> bool:
    if not path.is_file():
        return False
    with path.open("rb") as src:
        return hashlib.file_digest(src, "sha256").hexdigest() == digest


def wheels() -> list[tuple[str, str, str]]:
    package = json.loads((NPM / "package.json").read_text(encoding="utf-8"))
    lock = NPM / "pyodide-lock.json"
    # The release lock's info.version is a development tag, not the npm version.
    if (package["name"], package["version"], package["license"]) != ("pyodide", VERSION, "MPL-2.0"):
        raise ValueError(f"Expected pyodide@{VERSION}. Run npm ci first.")
    if not verified(lock, LOCK_SHA256):
        raise ValueError(f"Unexpected pyodide-lock.json for {VERSION}")
    packages = json.loads(lock.read_text(encoding="utf-8"))["packages"]
    pending = list(PACKAGES)
    seen = set()
    files = []
    while pending:
        # E.g. pydantic depends on pydantic_core, keyed as pydantic-core.
        name = re.sub(r"[-_.]+", "-", pending.pop().lower())
        if name in seen:
            continue
        seen.add(name)
        entry = packages[name]
        filename = entry["file_name"]
        if not re.fullmatch(r"[A-Za-z0-9_.+-]+\.whl", filename):
            raise ValueError(f"Unexpected wheel filename: {filename}")
        files.append((filename, CDN + filename, entry["sha256"]))
        pending.extend(entry["depends"])
    return files


def stage(dest: Path, source: tuple[str, str, str]) -> None:
    name, url, digest = source
    target = dest / name
    if verified(target, digest):
        print(f"Verified {name}", flush=True)
        return
    cached = CACHE / name
    reuse = dest != CACHE and verified(cached, digest)
    # Publish only fully verified downloads, and keep failed builds resumable.
    with tempfile.TemporaryDirectory(dir=dest) as tmp:
        partial = Path(tmp) / name
        for attempt in range(4):
            try:
                if reuse:
                    shutil.copyfile(cached, partial)
                else:
                    request = Request(url, headers={"Accept-Encoding": "identity"})
                    with urlopen(request, timeout=90) as response, partial.open("wb") as output:
                        shutil.copyfileobj(response, output, length=256 * 1024)
                if not verified(partial, digest):
                    raise ValueError("SHA-256 mismatch")
                partial.replace(target)
                print(f"{'Reused' if reuse else 'Downloaded'} {name}", flush=True)
                return
            except (OSError, HTTPException, ValueError) as exc:
                if attempt == 3:
                    raise RuntimeError(f"Cannot stage {name}: {exc}") from exc
                print(f"Retrying {name}: {exc}", flush=True)
                reuse = False
                time.sleep(2 ** attempt)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dest", metavar="DEST", type=Path)
    dest = parser.parse_args().dest.resolve()
    files = wheels()
    dest.mkdir(parents=True, exist_ok=True)
    for name in RUNTIME:
        shutil.copyfile(NPM / name, dest / name)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda source: stage(dest, source), [*files, MPL]))
    total = sum((dest / name).stat().st_size for name in (*RUNTIME, *(f[0] for f in files), "LICENSE"))
    print(f"Pyodide {VERSION}, {len(files)} wheels, {total / 1024**2:.2f} MiB in {dest}")


if __name__ == "__main__":
    main()
