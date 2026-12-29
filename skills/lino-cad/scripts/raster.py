"""Rasterize the same architectural marks as the SVG/DXF, without a browser."""
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from engine import drawing_primitives as drawing


def _typeface():
    for path in ("msyh.ttc", "/System/Library/Fonts/PingFang.ttc",
                 "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
                 "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", "simhei.ttf"):
        try:
            return ImageFont.truetype(path, 24).path
        except OSError:
            continue
    return None


def render_png(plan, view_box, destination: Path):
    left, top, width, height = view_box
    scale = 4096 / max(width, height)
    sheet = Image.new("RGB", (round(width * scale), round(height * scale)), "white")
    pen = ImageDraw.Draw(sheet)
    face = _typeface()

    @lru_cache(maxsize=64)
    def font(size):
        return ImageFont.truetype(face, size) if face else ImageFont.load_default(size=size)

    def point(x, y):
        return round((x - left) * scale), round((y - top) * scale)

    def label(x, y, text, size, color, vertical=False):
        f = font(max(8, round(size * scale)))
        if vertical:
            box = f.getbbox(text)
            mask = Image.new("L", (box[2] - box[0] + 4, box[3] - box[1] + 4))
            ImageDraw.Draw(mask).text((2 - box[0], 2 - box[1]), text, font=f, fill=255)
            mask = mask.transpose(Image.Transpose.ROTATE_90)
            cx, cy = point(x, y)
            sheet.paste(color, (cx - mask.width // 2, cy - mask.height // 2), mask)
        else:
            pen.text(point(x, y), text, fill=color, font=f, anchor="mm")

    def dimension(values, color, weight):
        vertical, length, baseline, size = drawing._dimension_params(values)
        x, y, _, _, z = values
        sign = 1 if z > baseline else -1

        def loc(u, v):
            return (z + v, y - u) if vertical else (x + u, z + v)

        def line(a, b, c, d, thickness=weight):
            pen.line([point(*loc(a, b)), point(*loc(c, d))], color, thickness)

        line(-45, 0, length + 45, 0)
        for p in (0, length):
            line(p, baseline - z + sign * 40, p, sign * 68)
            line(p - 47, 47, p + 47, -47, max(1, round(24 * scale)))
        label(*loc(length / 2, -64 - size * .35), str(length), size, color, vertical)

    marks, _ = drawing._draft(plan)
    for mark in marks:
        x, y, *rest = mark.values
        color, stroke = drawing.LAYERS[mark.layer][-2:]
        weight = max(1, round(stroke * scale))
        if mark.kind == "rect":
            w, h = rest
            fill = color if mark.layer in {"wall", "door"} else None
            radius = min(45, w / 4, h / 4) if mark.layer == "furniture" else 0
            pen.rounded_rectangle([point(x, y), point(x + w, y + h)], round(radius * scale),
                                  fill=fill, outline=color, width=weight)
        elif mark.kind == "line":
            pen.line([point(x, y), point(*rest)], color, weight)
        elif mark.kind in {"circle", "arc"}:
            r = rest[0]
            bbox = [point(x - r, y - r), point(x + r, y + r)]
            if mark.kind == "circle":
                pen.ellipse(bbox, outline=color, width=weight)
            else:
                start = 0 if rest[1] > 0 else 270
                pen.arc(bbox, start, start + 90, fill=color, width=weight)
        elif mark.kind == "dim":
            dimension(mark.values, color, weight)
        elif mark.kind == "text":
            text, size = rest
            if text.endswith(" m²"):
                color = "#5b7881"
            elif face is None and not text.isascii():
                # The schedule in the accompanying Markdown maps IDs to room names.
                text = mark.target
            label(x, y, text, size, color)
    sheet.resize((sheet.width // 2, sheet.height // 2), Image.Resampling.LANCZOS).save(destination)
