"""Run the standalone Skill from outside its install directory."""
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
from xml.etree import ElementTree as ET

import ezdxf
from PIL import Image
import pytest

from backend import geometry
from scripts import package_source


@pytest.fixture
def cli(tmp_path):
    # Install only the release manifest, without the repository or its caches.
    package_source.sync_skill()
    skill = tmp_path / "installed skills" / "lino-cad"
    for name in package_source.SKILL_FILES:
        (skill / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(package_source.SKILL / name, skill / name)

    def run(*args, reject=False):
        result = subprocess.run(
            [sys.executable, "-E", "-B", "-X", "utf8", skill / "scripts/lino.py", *args],
            cwd=tmp_path, capture_output=True, encoding="utf-8", timeout=60,
        )
        if reject:
            assert result.returncode != 0 and result.stderr.startswith("Lino CAD ·"), result.stderr
            return
        assert result.returncode == 0, result.stderr
        return json.loads(result.stdout)

    return run


def test_create_standalone_bundle(cli, tmp_path):
    result = cli("create", "--width", "12000", "--depth", "9000", "--bedrooms", "3",
                 "--bathrooms", "2", "--out", "plan")
    base = tmp_path / "plan/LinoCAD-R0"
    files = {base.with_suffix(ext) for ext in (".json", ".dxf", ".svg", ".png", ".html", ".md")}
    assert result["revision"] == 0
    assert set(map(Path, result["files"])) == set(base.parent.iterdir()) == files
    project = json.loads(base.with_suffix(".json").read_text("utf-8"))
    plan = project["plan"]
    assert project["format"] == "lino-1" and project["revision"] == 0
    assert plan == geometry.create_plan(12000, 9000, 3, 2, False)
    drawing = geometry.drawing(plan)

    doc = ezdxf.readfile(base.with_suffix(".dxf"))
    assert doc.units == 4 and not doc.audit().errors
    assert len(doc.modelspace()) == drawing["count"]
    assert len(doc.modelspace().query("DIMENSION")) > 0
    svg = ET.parse(base.with_suffix(".svg"))
    assert len(svg.findall(".//*[@data-id]")) == drawing["count"]
    with Image.open(base.with_suffix(".png")) as image:
        low, high = image.convert("L").getextrema()
        assert image.format == "PNG" and high - low > 100
    html = base.with_suffix(".html").read_text("utf-8")
    scene = re.search(r'<script [^>]*type="application/json"[^>]*>(.*?)</script>', html, re.S)
    assert scene, "Missing embedded drawing in the offline preview"
    data = json.loads(scene[1])
    assert data["plan"] == plan and data["drawing"]["scene"] == drawing["scene"]
    assert "D03" in base.with_suffix(".md").read_text("utf-8")


def test_edit_workbench_project(cli, tmp_path):
    plan = geometry.create_plan()
    project = tmp_path / "原图.json"
    project.write_text(json.dumps({"format": "lino-1", "plan": plan, "revision": 2}), "utf-8")
    original = project.read_bytes()
    result = cli("edit", project, "--move", "D03", "200", "--resize", "D03", "1000",
                 "--rename", "R03", "画室", "--out", "next")
    updated = cli("inspect", "next/LinoCAD-R3.json")
    assert updated["revision"] == result["revision"] == 3
    geometry.validate_plan(updated["plan"])
    door = updated["plan"]["doors"][2]
    assert (door["left"], door["width"], door["name"]) == (plan["doors"][2]["left"] + 200, 1000, "画室门")
    assert project.read_bytes() == original


def test_reject_out_of_bounds_and_corrupt_input(cli, tmp_path):
    cli("create", "--width", "6400", "--depth", "9000", "--bedrooms", "1",
        "--bathrooms", "1", "--out", "bad", reject=True)
    project = tmp_path / "source.json"
    plan = geometry.create_plan()
    project.write_text(json.dumps({"plan": plan}), "utf-8")
    cli("edit", project, "--move", "D03", "-5000", "--out", "bad", reject=True)
    plan["rooms"][0]["area"] += 1
    for invalid in ("{", json.dumps({"plan": plan})):
        project.write_text(invalid, "utf-8")
        cli("edit", project, "--move", "D03", "100", "--out", "bad", reject=True)
    assert not (tmp_path / "bad").exists()


def test_preserve_existing_output(cli, tmp_path):
    project = tmp_path / "source.json"
    project.write_text(json.dumps({"plan": geometry.create_plan()}), "utf-8")
    existing = tmp_path / "existing"
    existing.mkdir()
    marker = existing / "LinoCAD-R1.json"
    marker.write_text("keep", "utf-8")
    cli("edit", project, "--move", "D03", "100", "--out", existing, reject=True)
    assert list(existing.iterdir()) == [marker] and marker.read_text("utf-8") == "keep"
