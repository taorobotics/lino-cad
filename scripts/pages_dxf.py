"""Build the pure-Python DXF archive for the browser, without invoking pip.

Usage: python scripts/pages_dxf.py DEST [--wheelhouse DIRECTORY]
Pyodide supplies NumPy and typing-extensions. The three pinned universal
wheels below contain Python implementations and require no native libraries.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from io import BytesIO
from pathlib import Path, PurePosixPath
from tempfile import NamedTemporaryFile
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


WHEELS = (
    (
        "ezdxf-1.4.5-py3-none-any.whl",
        "fb/d7/9f420747a1edf562cabff228f8d1f7a16530ad021ea6f84c775ca15dec9b",
        "70a79ec7d40990f60453e3c87ffe9f668907ee061cf6f4c0a3794d032ec2b40e",
    ),
    (
        "fonttools-4.69.1-py3-none-any.whl",
        "43/ef/3575cacafe63d7d78b639e815bb3637cd0a66c6365efc5aed636a92cdb12",
        "20e9dfac71694d9eeae48bb53c877bdf43b914794d69a769940728a1929cc835",
    ),
    (
        "pyparsing-3.3.4-py3-none-any.whl",
        "ec/8b/ce4d6756098c77d74e9a6d7c9c3f705d72c66f9e05f4af7a0305c6a2dbb3",
        "908d480b884e4c8418067f47abf4c4a90ac920b2b4e9436d6ca18080337b2dac",
    ),
)


def _wheel(spec, wheelhouse):
    name, location, digest = spec
    if wheelhouse is None:
        url = f"https://files.pythonhosted.org/packages/{location}/{name}"
        with urlopen(url, timeout=60) as response:
            data = response.read(8 * 1024 * 1024)
    else:
        data = (wheelhouse / name).read_bytes()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f"Invalid SHA-256 for {name}")
    return data


def _add_package(archive, data):
    with ZipFile(BytesIO(data)) as wheel:
        names = sorted(wheel.namelist())
        if not any(n.endswith(".dist-info/licenses/LICENSE") for n in names):
            raise ValueError("Wheel is missing its license")
        for name in names:
            path = PurePosixPath(name)
            if path.is_absolute() or ".." in path.parts or "\\" in name:
                raise ValueError("Unsafe file name in wheel")
            # Exclude all native binaries and Cython sources. Without a native
            # vector module ezdxf.acc selects its Python fallback on import.
            if not (name.endswith((".py", ".dist-info/METADATA")) or ".dist-info/licenses/" in name):
                continue
            info = ZipInfo(name)  # fixed timestamp for reproducible builds
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            archive.writestr(info, wheel.read(name), compress_type=ZIP_DEFLATED, compresslevel=9)


def build(dest: Path, wheelhouse: Path | None = None) -> Path:
    with ThreadPoolExecutor(max_workers=len(WHEELS)) as workers:
        wheels = list(workers.map(lambda spec: _wheel(spec, wheelhouse), WHEELS))
    dest.mkdir(parents=True, exist_ok=True)
    target = dest / "dxf.zip"
    with NamedTemporaryFile(dir=dest, delete=False) as tmp:
        temporary = Path(tmp.name)
    try:
        with ZipFile(temporary, "w") as archive:
            for data in wheels:
                _add_package(archive, data)
        temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)
    return target


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dest", type=Path, metavar="DEST")
    parser.add_argument("--wheelhouse", type=Path, help="Use pinned wheels already downloaded here")
    args = parser.parse_args()
    output = build(args.dest, args.wheelhouse)
    print(f"Built {output} ({output.stat().st_size:,} bytes)")
