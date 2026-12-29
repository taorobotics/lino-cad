---
name: lino-cad
description: "本地绘制单层矩形住宅户型，生成带尺寸标注的 DXF、可编辑的 Lino CAD 工程 JSON、SVG、PNG、可旋转的离线 3D 网页和设计说明。需要从文字或尺寸画户型，或根据参数工程移动门、改门宽、重命名房间时使用。Draft residential floor plans and edit Lino CAD parametric projects locally. Does not edit arbitrary DXF or DWG files."
license: MIT
---

# Lino CAD

把用户要求转换为整数毫米和房间数量，实际运行本地绘图脚本。无需启动服务或配置模型 API 密钥。

## 准备

以本文件所在目录为 Skill 根目录。命令中的 `<cli>` 替换为该目录下 `scripts/lino.py` 的绝对路径。在用户工作区运行，路径有空格时加引号。使用安装了本目录 `requirements.txt` 的 Python 3.10+，优先使用此 Skill 的独立虚拟环境（如根目录下的 `.venv`）。缺依赖时可在虚拟环境用 `python -m pip install -r "<Skill 根目录>/requirements.txt"` 安装。安装依赖可能需要联网，绘图和预览均可离线。

## 新建户型

```sh
python "<cli>" create --width 12000 --depth 9000 --bedrooms 3 --bathrooms 2 --out "三居方案-R0"
```

- 开间 6500–24000 mm，进深 5600–18000 mm，1–3 卧、1–2 卫、厨房和一个共享客餐空间。需要独立书房时加 `--study`。部分组合需要更大的开间。
- 只给面积时，外轮廓长宽没有唯一解。用户允许自由设计时可按合理比例出草案并说明假设。涉及既有尺寸或关键条件不清时先核实。不要默默改变用户给定的尺寸和房间数。
- 脚本不能指定独立阳台、多层、异形外墙或任意墙位，也不直接识别图片、PDF 或修改 DWG。说明未满足的条件。图片或 PDF 描图可用 [Lino CAD 网页工作台](https://cad.quizwink.com/)。
- 每次 `--out` 指定全新目录，保留此前的图纸。需要多套方案时按要求改变参数，相同参数生成相同布局。

## 修改已有工程

先用 `inspect` 读取 Skill 或网页导出的参数工程 JSON。根据当前房名、房号和门的 `roomId` 确定目标。不要猜编号或手改坐标。若有多个同类房间，先确定用户指的是哪间。

```sh
python "<cli>" inspect "三居方案-R0/LinoCAD-R0.json"
python "<cli>" edit "三居方案-R0/LinoCAD-R0.json" --move D02 300 --resize D03 950 --rename R04 儿童房 --out "三居方案-R1"
```

按移动、调宽、改名的顺序执行，每项可重复。门沿水平墙移动，右正左负。门宽修改保持左边缘不变，允许 600 mm 到该门的 `maxWidth`，两侧至少各留 100 mm。房名不重复，限 1–8 个字符。越界时根据提示给出可行范围，不要擅自改成其他尺寸。新版 JSON 是本次修改后的快照，保留旧文件以便恢复。

## 交付

以脚本成功返回的 `files` 为准，核对本次修改和房间尺寸。给出图纸和预览的可点击文件链接，按需展示 PNG。提供 JSON 以便继续修改，也可在网页「我的图纸」导入。离线 HTML 可旋转和缩放，DXF 为毫米制 R2010。若系统缺少常见中文字体，PNG 会使用房号，Markdown 表格提供名称对照。

区分外轮廓面积与分间估算面积。设计用于讨论，墙高和家具为示意，施工或报审前需现场核实并由专业人员复核。
