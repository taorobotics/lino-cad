"""Raster input is decoded per request. No source files or page cache on disk."""
from __future__ import annotations

import base64
from io import BytesIO
import math
from threading import Lock

import cv2 as cv
import numpy as np
from PIL import Image, ImageOps

MAX_BYTES = 24 * 1024 * 1024
MAX_PIXELS = 32_000_000
EDGE = 1400
# PDFium is not thread safe, including across different documents.
_PDF = Lock()


def read_page(data: bytes, page: int):
    if not data or len(data) > MAX_BYTES or page < 1:
        raise ValueError("请上传不超过 24 MiB 的图片或 PDF，页码从 1 开始。")
    if data[:5] == b"%PDF-":
        import pypdfium2 as pdf
        with _PDF:
            try:
                with pdf.PdfDocument(data) as doc:
                    pages = len(doc)
                    if not 1 <= page <= pages:
                        raise ValueError("页码超出范围。")
                    p = doc[page-1]
                    w, h = p.get_size()
                    if not (1 <= w <= 30000 and 1 <= h <= 30000) or min(w,h)*15 < max(w,h):
                        raise ValueError("页面尺寸异常，请改用截图。")
                    bitmap = p.render(scale=min(8, 5030/max(w,h)), rev_byteorder=False)
                    try:
                        return bitmap.to_numpy().copy(), pages
                    finally:
                        bitmap.close()
                        p.close()
            except (pdf.PdfiumError, IndexError, RuntimeError, OSError, OverflowError):
                raise ValueError("无法解析 PDF，请先解密或改用单页截图。") from None
    if page != 1:
        raise ValueError("图片只有一页。")
    try:
        with Image.open(BytesIO(data), formats=["PNG", "JPEG", "WEBP"]) as im:
            if im.width * im.height > MAX_PIXELS or max(im.size)>12000 or min(im.size)<100:
                raise ValueError("请使用 3200 万像素以内、短边至少 100 像素的图片。")
            im = ImageOps.exif_transpose(im)
            im.thumbnail((5030, 5030), Image.Resampling.LANCZOS)
            if im.mode in ("RGBA", "LA") or "transparency" in im.info:
                rgba = im.convert("RGBA")
                im = Image.new("RGB", im.size, "white")
                im.paste(rgba, mask=rgba.getchannel("A"))
            return cv.cvtColor(np.asarray(im.convert("RGB")), cv.COLOR_RGB2BGR), 1
    except (OSError, Image.DecompressionBombError, OverflowError, SyntaxError):
        raise ValueError("无法解析图片，请使用 PNG、JPEG、WebP 或 PDF 文件。") from None


def data_url(bgr, quality=94):
    ok, enc = cv.imencode(".jpg", bgr, [cv.IMWRITE_JPEG_QUALITY, quality])
    if not ok:
        raise ValueError("预览生成失败。")
    return "data:image/jpeg;base64," + base64.b64encode(enc).decode("ascii")


def ink(bgr):
    gray = cv.cvtColor(bgr, cv.COLOR_BGR2GRAY)
    # Keep original thin window mullions and arc strokes, even on tinted paper.
    _, mask = cv.threshold(gray, 0, 255, cv.THRESH_BINARY_INV | cv.THRESH_OTSU)
    if cv.countNonZero(mask) > .6*mask.size:
        mask = cv.bitwise_not(mask)
    return mask


def preview(data, page):
    bgr, pages = read_page(data, page)
    h,w = bgr.shape[:2]
    # Downsample only after locating the largest connected architectural drawing.
    mask = ink(bgr)
    contours, _ = cv.findContours(mask, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)
    choices = []
    for c in contours:
        x,y,a,b = cv.boundingRect(c)
        if a < w*.12 or b < h*.12 or min(a,b)*5 < max(a,b):
            continue
        block = mask[y:y+b, x:x+a]
        n = cv.countNonZero(block)
        if .008*a*b < n < .53*a*b:
            choices.append((cv.arcLength(c, True) + math.sqrt(n)*6, x,y,a,b))
    box = [0,0,1,1]
    if choices:
        _,x,y,a,b = max(choices)
        pad = max(4, round(.0065*max(a,b)))
        box = [max(0,(x-pad)/w),max(0,(y-pad)/h),min(1,(x+a+pad)/w),min(1,(y+b+pad)/h)]
    r = min(1, 2050/max(w,h))
    thumb = cv.resize(bgr, None, fx=r,fy=r, interpolation=cv.INTER_AREA)
    return dict(page=page,pages=pages,width=w,height=h,image=data_url(thumb),box=box)


def crop_page(data, page, box, mm, span):
    try:
        left,top,right,bottom = map(float,box.split(","))
        if not (0 <= left < right <= 1 and 0 <= top < bottom <= 1):
            raise ValueError()
    except ValueError:
        raise ValueError("请框选有效的户型范围。") from None
    image, _ = read_page(data,page)
    h,w = image.shape[:2]
    region = image[round(top*h):round(bottom*h),round(left*w):round(right*w)]
    a,b = region.shape[:2]
    if min(a,b)<96 or min(a,b)*6 < max(a,b):
        raise ValueError("选区太小或过窄，请重新框选单套户型。")
    scale = EDGE / max(a,b)
    part = cv.resize(region, None, fx=scale,fy=scale, interpolation=cv.INTER_CUBIC)
    if mm and not .001 <= span <= 1:
        raise ValueError("请在图上标定一段已知的水平距离。")
    unit = mm*b/(span*w*part.shape[1]) if mm else 0
    if not 0 <= unit <= 10000:
        raise ValueError("标定比例超出范围。")
    mask = ink(part)
    n = cv.countNonZero(mask)
    if not .002*mask.size <= n <= .43*mask.size:
        raise ValueError("未找到清晰线稿，请框选浅色底或深色底的平面图。")
    return part, mask, unit
