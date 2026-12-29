"""Offline, file-based interface to Lino CAD's parametric drawing engine."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import time

from engine import geometry as cad


def read_project(path):
    with path.open("rb") as stream:
        data = stream.read(2 * 1024 * 1024 + 1)
    if len(data) > 2 * 1024 * 1024:
        raise ValueError("工程 JSON 超过 2 MiB。")
    obj = json.loads(data.decode("utf-8-sig"))
    if not isinstance(obj, dict) or obj.get("format", "lino-1") != "lino-1":
        raise ValueError("请提供 Lino CAD 参数户型的工程 JSON。")
    plan = obj.get("plan", obj)
    if isinstance(plan, dict) and plan.get("kind") == "trace":
        raise ValueError("请在 Lino CAD 网页工作台编辑图片或 PDF 还原的工程。")
    cad.validate_plan(plan)
    revision = obj.get("revision", 0)
    if type(revision) is not int or revision < 0:
        raise ValueError("工程版本号无效。")
    return plan, revision


def describe(plan, revision, changes):
    w, d = plan["width"], plan["depth"]
    lines = [
        f"# 户型方案 · R{revision}",
        "",
        f"开间 {w} mm，进深 {d} mm，外轮廓面积 {w * d / 1e6:.2f} m²。",
        f'{plan["bedrooms"]} 室 1 厅 {plan["bathrooms"]} 卫，含厨房'
        + ("和独立书房。" if plan["study"] else "。"),
        "",
        "## 本次操作",
        "",
        *[f"- {change}" for change in changes],
        "",
        "## 分间与门洞",
        "",
        "| 房间 | 编号 | 净宽 × 净深 (mm) | 估算面积 (m²) | 门号 | 门宽 (mm) | 左侧墙段 (mm) |",
        "| --- | --- | ---: | ---: | --- | ---: | ---: |",
    ]
    for room, door in zip(plan["rooms"], plan["doors"], strict=True):
        lines.append(f'| {room["name"]} | {room["id"]} | {room["w"]} × {room["h"]} '
                     f'| {room["area"]:.2f} | {door["id"]} | {door["width"]} | {door["left"]} |')
    lines.extend([
        "",
        "房间净尺寸按矩形主体计算。客厅估算面积包含相连的公共通道。外轮廓面积包含墙体。",
        "",
        "## 继续使用",
        "",
        "- 打开 HTML，可离线旋转查看空间。平面预览使用 SVG 或 PNG。",
        "- DXF 使用 R2010 格式，单位为毫米。中文字体如有缺失，可替换为本机中文字体。",
        "- 在 [Lino CAD](https://cad.quizwink.com/) 的「我的图纸」导入 JSON 继续编辑。",
        "",
        "本图为单层户型草案，墙高与家具仅供示意。施工或报审前须核实现场尺寸并由专业人员复核。",
        "",
    ])
    return "\n".join(lines)


def preview_html(plan, drawing):
    template = Path(__file__).resolve().parents[1] / "assets" / "preview.html"
    data = json.dumps({"plan": plan, "drawing": {"scene": drawing["scene"]}},
                      ensure_ascii=False, allow_nan=False).replace("<", "\\u003c")
    return template.read_text("utf-8").replace("__LINO_DATA__", data)


def save(folder, plan, revision, changes):
    from raster import render_png

    folder = folder.resolve()
    if folder.exists():
        raise ValueError(f"输出目录已存在，请另选新目录以保留原有文件。{folder}")
    folder.parent.mkdir(parents=True, exist_ok=True)
    drawing = cad.drawing(plan)
    project = {"format": "lino-1", "plan": plan, "revision": revision,
               "changes": [{"title": item, "time": int(time.time() * 1000)} for item in changes]}
    view_box = " ".join(map(str, drawing["viewBox"]))
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view_box}" '
           'font-family="Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif">'
           f'<title>Lino CAD · R{revision}</title>{drawing["svg"]}</svg>')
    html = preview_html(plan, drawing)
    # Publish a complete revision only after the engine's DXF read-back and all previews succeed.
    with TemporaryDirectory(dir=folder.parent) as temp:
        out = Path(temp) / "bundle"
        out.mkdir()
        base = out / f"LinoCAD-R{revision}"
        base.with_suffix(".dxf").write_bytes(cad.export_dxf(plan))
        base.with_suffix(".json").write_text(json.dumps(project, ensure_ascii=False, indent=2), "utf-8")
        base.with_suffix(".md").write_text(describe(plan, revision, changes), "utf-8")
        base.with_suffix(".svg").write_text(svg, "utf-8")
        base.with_suffix(".html").write_text(html, "utf-8")
        render_png(plan, drawing["viewBox"], base.with_suffix(".png"))
        out.rename(folder)
    return sorted(str(p) for p in folder.iterdir())


def main():
    cli = argparse.ArgumentParser(description="Lino CAD · 本地绘制单层矩形户型，长度均为整数毫米。")
    commands = cli.add_subparsers(dest="action", required=True)
    new = commands.add_parser("create", help="绘制新户型")
    new.add_argument("--width", type=int, required=True, help="开间 6500–24000")
    new.add_argument("--depth", type=int, required=True, help="进深 5600–18000")
    new.add_argument("--bedrooms", type=int, required=True, choices=(1, 2, 3))
    new.add_argument("--bathrooms", type=int, required=True, choices=(1, 2))
    new.add_argument("--study", action="store_true", help="另加书房")
    info = commands.add_parser("inspect", help="验证工程并查看房号与门号")
    edit = commands.add_parser("edit", help="调整门位、门宽或房名，可重复或组合使用")
    for parser in (info, edit):
        parser.add_argument("project", type=Path, help="Lino CAD 参数工程 JSON")
    for parser in (new, edit):
        parser.add_argument("--out", type=Path, required=True, help="新建的输出目录")
    edit.add_argument("--move", nargs=2, action="append", metavar=("DOOR", "DELTA"), help="右正左负")
    edit.add_argument("--resize", nargs=2, action="append", metavar=("DOOR", "WIDTH"), help="保持左边界不动")
    edit.add_argument("--rename", nargs=2, action="append", metavar=("ROOM", "NAME"))
    args = cli.parse_args()
    if args.action == "create":
        plan = cad.create_plan(args.width, args.depth, args.bedrooms, args.bathrooms, args.study)
        revision, changes = 0, ["新建参数户型"]
    else:
        plan, revision = read_project(args.project)
        if args.action == "inspect":
            print(json.dumps({"revision": revision, "plan": plan}, ensure_ascii=False, indent=2))
            return
        changes = []
        for target, delta in args.move or []:
            plan = cad.edit_plan(plan, dict(op="move_door", target=target, delta=int(delta)))
            changes.append(f"门 {target} 水平位移 {int(delta):+d} mm（向右为正）")
        for target, width in args.resize or []:
            plan = cad.edit_plan(plan, dict(op="resize_door", target=target, width=int(width)))
            changes.append(f"门 {target} 的门宽改为 {int(width)} mm")
        for target, name in args.rename or []:
            plan = cad.edit_plan(plan, dict(op="rename_room", target=target, name=name))
            changes.append(f"房间 {target} 改名为「{name}」")
        if not changes:
            cli.error("请指定 --move、--resize 或 --rename。")
        revision += 1
    files = save(args.out, plan, revision, changes)
    print(json.dumps({"revision": revision, "changes": changes, "files": files}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        main()
    except ModuleNotFoundError as error:
        sys.exit(f"缺少 {error.name}，请用当前 Python 安装 Skill 目录的 requirements.txt。")
    except (ValueError, OSError, RecursionError) as error:
        sys.exit(f"Lino CAD · {error}")
