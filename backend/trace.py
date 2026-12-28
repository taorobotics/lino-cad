"""Source-faithful tracing. A model can label lines but cannot relocate them."""
from __future__ import annotations

import cv2 as cv
import numpy as np

from .trace_input import data_url, crop_page
from .trace_lines import analyze, numbered

COLORS = {"detail":"#85989e", "wall":"#203745", "window":"#217dbd", "door":"#008679"}


def prepare(data, page, box, mm, span, ai):
    part,mask,unit = crop_page(data,page,box,mm,span)
    doors,thick,thin,items = analyze(mask)
    marked = numbered(part,items) if ai and items else ""
    return (part,unit,doors,thick,thin,items), marked


def _ring(contour):
    approx = cv.approxPolyDP(contour, .85, True)
    if len(approx)<3 or abs(cv.contourArea(approx)) < 2:
        return []
    return approx.reshape(-1).tolist()


def _paths(mask):
    # Separate islands and holes to preserve window mullions in both SVG and CAD.
    contours, hierarchy = cv.findContours(mask,cv.RETR_CCOMP,cv.CHAIN_APPROX_SIMPLE)
    out = []
    if hierarchy is None:
        return out
    for i,(_,_,child,parent) in enumerate(hierarchy[0]):
        if parent!=-1:
            continue
        exterior = _ring(contours[i])
        if not exterior:
            continue
        poly = [exterior]
        while child!=-1:
            hole = _ring(contours[child])
            if hole:
                poly.append(hole)
            child = hierarchy[0][child][0]
        out.append(poly)
    return out


def _partition(doors,thick,thin,items,labels):
    # Partition the original foreground; no infill of missing walls or windows.
    classes = np.zeros_like(thin)
    for layer,number in [('wall',1),('window',2)]:
        for item in items:
            if labels.get(item["id"],item["hint"]) != layer:
                continue
            x,y,u,v = item["box"]
            cv.rectangle(classes,(x-4,y-4),(u+4,v+4),number,-1)
    for d in doors:
        x,y,r = round(d["x"]),round(d["y"]),round(d["r"])
        dx,dy = (r*d["sx"],0) if d["axis"]=="x" else (0,r*d["sy"])
        pad = max(12,round(r*.24))
        cv.rectangle(classes,(min(x,x+dx)-6,min(y,y+dy)-6),
                     (max(x,x+dx)+6,max(y,y+dy)+6),3,-1)
        if dx:
            cv.rectangle(classes,(min(x,x+dx),y-pad),(max(x,x+dx),y+pad),3,-1)
        else:
            cv.rectangle(classes,(x-pad,min(y,y+dy)),(x+pad,max(y,y+dy)),3,-1)
    paths = {}
    for n,layer in enumerate(("detail","wall","window","door")):
        strokes = cv.bitwise_and(thin,cv.compare(classes,n,cv.CMP_EQ))
        if layer=="wall":
            strokes = cv.bitwise_or(strokes,thick)
        paths[layer] = _paths(strokes)
    rings = [ring for group in paths.values() for poly in group for ring in poly]
    if len(rings)>3000 or sum(map(len,rings))>60000:
        raise ValueError("图元过多，请缩小选区或上传更清晰的线稿。")
    if not rings and not doors:
        raise ValueError("未找到可还原的墙线，请重新框选。")
    return paths


def _svg(drawing):
    w,h = drawing["width"],drawing["height"]
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">']
    for layer,color in COLORS.items():
        svg.append(f'<g data-layer="{layer}" fill="{color}" stroke="{color}" stroke-width="1.15" '
                   'stroke-linejoin="round" fill-rule="evenodd">')
        for poly in drawing["paths"][layer]:
            d = "".join("M"+" ".join(map(str,ring))+"Z" for ring in poly)
            svg.append(f'<path d="{d}"/>')
        if layer=="door":
            for door in drawing["doors"]:
                x,y,r = door["x"],door["y"],door["r"]
                sx,sy = door["sx"],door["sy"]
                end = (x+sx*r,y) if door["axis"]=="y" else (x,y+sy*r)
                svg.append(f'<path d="M{x} {y}L{end[0]} {end[1]}" fill="none" stroke-width="6"/>')
                sweep = int(sx==sy)
                svg.append(f'<path d="M{x+sx*r} {y}A{r} {r} 0 0 {sweep} {x} {y+sy*r}" '
                           'fill="none" stroke-width="2.7"/>')
        svg.append('</g>')
    return "".join(svg)+"</svg>"


def finish(info,labels,model):
    part,unit,doors,thick,thin,items = info
    paths = _partition(doors,thick,thin,items,labels)
    h,w = thin.shape
    drawing = dict(width=w,height=h,mmPerPixel=unit,doors=doors,paths=paths)
    counts = {layer:len(group) for layer,group in paths.items()}
    counts['door'] = len(doors)
    notes = []
    if labels:
        notes.append(f"视觉模型分层 {len(labels)}/{len(items)} 组候选线。未分类的线组沿用图形规则。")
    elif not items:
        notes.append("未发现成组平行线，仅提取原图轮廓，未调用模型。")
    notes.append("门按直角开启弧计数，其余为线稿轮廓数。请复核窗框、栏杆与设备线。")
    return dict(image=data_url(part,97),svg=_svg(drawing),drawing=drawing,counts=counts,notes=notes,
                model=model if labels else "")
