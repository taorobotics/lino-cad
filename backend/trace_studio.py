"""Studio adapter for a calibrated trace. Keep the source immutable across revisions."""
from __future__ import annotations

import hashlib
import json

import cv2 as cv
import numpy as np

from . import furniture_edit, trace, trace_export
from .furniture_symbols import symbols as furniture_symbols
from .trace_structure import structure


def _origin(symbol):
    axis = symbol["axis"]
    return symbol[axis] + min(0, symbol["s" + axis] * symbol["r"])


def _position(index, symbol, run, scale, old=None):
    horizontal = symbol["axis"] == "x"
    at = _origin(symbol)
    width0 = round(symbol["r"] * scale)
    left0 = max(0, round((at - run["start"]) * scale))
    span = left0 + width0 + max(0, round((run["end"] - at - symbol["r"]) * scale))
    left, width = (old.get("left"), old.get("width")) if old is not None else (left0, width0)
    if type(left) is not int or type(width) is not int or width0 <= 0:
        raise ValueError("门洞参数必须使用整数毫米。")
    if not 0 <= left <= span - width:
        low, high = ("左", "右") if horizontal else ("上", "下")
        raise ValueError(f"门位超出连续墙段。{low}侧和{high}侧需预留足够空间，请缩短移距或调整门宽。")
    maximum = min(max(width0, 1500), span - left)
    if not min(width0, 600) <= width <= maximum:
        raise ValueError(f"当前门位支持 {min(width0,600)} 至 {maximum} mm 的门宽。")
    middle = round((at*scale + left-left0 + width/2), 2)
    cross = round(run["cross"] * scale, 2)
    return dict(id=f"D{index+1:02d}", name="平开门", roomId="", left=left, right=span-left-width,
                x=middle if horizontal else cross, y=cross if horizontal else middle,
                axis=symbol["axis"], sx=symbol["sx"], sy=symbol["sy"],
                width=width, maxWidth=maximum, thick=max(1,round(run["thick"]*scale)))


def _furnish(plan, shape, edits):
    source = plan["trace"]
    scale = source["mmPerPixel"]
    original = [_position(i, sym, run, scale)
                for i, (sym, run) in enumerate(zip(source["doors"], shape["runs"], strict=True))]
    items = furniture_edit.restore(plan, original, _scene(shape, scale), edits)
    result = dict(plan, furniture=items)
    if edits:
        result["furnitureEdits"] = edits
    return result


def build(source, previous=None, edits=None):
    trace_export._validate(source)
    scale = source["mmPerPixel"]
    w, h = round(source["width"]*scale), round(source["height"]*scale)
    if not scale:
        raise ValueError("请先用已知水平尺寸校准原图，再进入三维工作台。")
    if min(w,h) < 1000 or max(w,h) > 60000 or min(source["width"], source["height"]) < 100:
        raise ValueError("当前比例不适合单套住宅，检查校准值是否为毫米。")
    shape = structure(source)
    if len(shape["floor"]) < 6 or not shape["walls"] or len(shape["walls"])+len(shape["windows"]) > 1400:
        raise ValueError("没有得到清晰、连续的墙体。请重新框选单套户型并核对墙体图层。")
    if previous is not None and (not isinstance(previous, list) or
                                len(previous) != len(source["doors"]) or
                                any(type(d) is not dict for d in previous)):
        raise ValueError("还原图门洞数量不一致。")
    doors = [_position(i, sym, run, scale, previous[i] if previous else None)
             for i,(sym,run) in enumerate(zip(source["doors"],shape["runs"], strict=True))]
    # Stable across JS JSON round trips (107.0 can come back as 107).
    def number(x):
        return int(x) if x == int(x) else float(x)
    fingerprint = dict(source,mmPerPixel=number(scale),
                       doors=[{**d, **{k:number(d[k]) for k in ('x','y','r','score')}} for d in source["doors"]])
    key = hashlib.sha256(json.dumps(fingerprint,sort_keys=True,separators=(',',':')).encode()).hexdigest()[:24]
    plan = dict(kind="trace",traceId=key,trace=source,width=w,depth=h,bedrooms=0,
                bathrooms=0,study=False,rooms=[],doors=doors)
    return _furnish(plan, shape, {} if edits is None else edits), shape


def check(plan):
    result, shape = build(plan.get("trace"), plan.get("doors"), plan.get("furnitureEdits"))
    if "furniture" not in plan and "furnitureEdits" not in plan:
        plan = dict(plan, furniture=result["furniture"])  # v0.6 project
    if result != plan:
        raise ValueError("还原图数据与原始几何不一致，请导入完整工程。")
    return result,shape


def edit(plan, shape, command):
    if command["op"] in ("move_furniture", "rotate_furniture"):
        return furniture_edit.edit(plan, _scene(shape, plan["trace"]["mmPerPixel"]), command)
    if command["op"] not in ("move_door","resize_door"):
        raise ValueError("还原工程支持调整门位、门宽、家具和标注。请新建图纸进行参数绘图。")
    i = next((i for i,d in enumerate(plan["doors"]) if d["id"] == command["target"]),None)
    if i is None:
        raise ValueError("找不到指定的门，请点选或提供门号。")
    doors = list(plan["doors"])
    old = doors[i]
    proposed = dict(old)
    if command["op"] == "move_door":
        delta = command["delta"]
        if not -old["left"] <= delta <= old["right"]:
            a,b = ("向上","向下") if old["axis"]=="y" else ("向左","向右")
            raise ValueError(f"{old['id']} 已到墙段边界。{a}最多 {old['left']} mm，{b}最多 {old['right']} mm。")
        proposed["left"] += delta
    else:
        proposed["width"] = command["width"]
    source = plan["trace"]
    doors[i] = _position(i,source["doors"][i],shape["runs"][i],source["mmPerPixel"],proposed)
    if old == doors[i]:
        raise ValueError("门位和宽度未发生变化。")
    return _furnish(dict(plan, doors=doors), shape, plan.get("furnitureEdits", {}))


def _box(axis, x0, x1, y0, y1):
    return (x0,y0,x1,y1) if axis=="x" else (y0,x0,y1,x1)


def _points(rect):
    x,y,u,v = rect
    return [[(x,y),(u,y),(u,v),(x,v)]]


def _clip(poly, cuts):
    """Keep distant source paths exact. Re-contour only the local wall strip."""
    x,y = zip(*poly[0])
    l,t,r,b = min(x),min(y),max(x),max(y)
    hits = [(x,y,u,v) for x,y,u,v in cuts if x<=r and y<=b and u>=l and v>=t]
    if not hits:
        return [poly]
    bitmap = np.zeros((b-t+1,r-l+1),dtype=np.uint8)
    cv.fillPoly(bitmap,[np.array(ring,dtype=np.int32) for ring in poly],255,offset=(-l,-t))
    original_area = cv.countNonZero(bitmap)
    for x,y,u,v in hits:
        cv.rectangle(bitmap,(round(x-l),round(y-t)),(round(u-l),round(v-t)),0,-1)
    if cv.countNonZero(bitmap) == original_area:
        return [poly]
    return [[[(i+l,j+t) for i,j in zip(ring[::2],ring[1::2])] for ring in polygon]
            for polygon in trace._paths(bitmap)]


def geometry(plan,shape):
    """Single source of truth for the plan SVG and the model-space DXF."""
    src = plan["trace"]
    s = src["mmPerPixel"]
    cuts, patches, symbols = [], [], []
    for i,(orig,d,run) in enumerate(zip(src["doors"],plan["doors"],shape["runs"])):
        axis = d["axis"]
        w = d["width"]/s
        start = (d[axis] - d["width"]/2)/s
        end = start+w
        hinge = start if orig["s"+axis] > 0 else end
        updated = dict(orig,r=w)
        updated[axis] = hinge
        symbols.append(updated)
        baseline = _position(i,orig,run,s)
        if d == baseline:
            continue
        c = run['cross']
        half = run['thick']/2
        lo,hi = run['start'],run['end']
        # Remove the old threshold and jambs only within this wall, then bridge
        # the exposed interval on either side with the measured wall thickness.
        cuts.append(_box(axis,lo-1,hi+1,c-half-5,c+half+5))
        for side,a,b in [('a',lo,start),('b',end,hi)]:
            if b-a>.04:
                patches.append((d['id']+'-'+side, 'wall', _points(_box(axis,a,b,c-half,c+half))))
        for side,pos in [('l',start),('r',end)]:
            patches.append((d['id']+'-'+side,'door',_points(_box(axis,pos-2,pos+2,c-half-2,c+half+2))))
    pieces = []
    for n,(layer,poly) in enumerate(trace_export._validate(src)):
        for j,part in enumerate(_clip(poly,cuts)):
            pieces.append((f"p{n}-{j}",layer,part))
    return pieces+patches,symbols


def _scene(shape,s):
    def mm(rects):
        return [{k:round(v*s,2) for k,v in r.items()} for r in rects]
    return dict(floor=[round(p*s,2) for p in shape["floor"]],walls=mm(shape["walls"]),
                windows=mm(shape["windows"]))


def present(plan,shape):
    parts,symbols = geometry(plan,shape)
    src = plan["trace"]
    s = src["mmPerPixel"]
    # Inferred fixtures belong to the preview only. CAD export continues to
    # use geometry(), preserving the original detail layer without guesses.
    scene = _scene(shape, s)
    scene["furniture"] = plan["furniture"]
    lines = []
    for uid,layer,poly in parts:
        path = "".join("M"+" ".join(f"{x:g},{y:g}" for x,y in ring)+"Z" for ring in poly)
        color = trace.COLORS[layer]
        lines.append(f'<path data-id="{uid}" data-layer="{layer}" data-traced="1" d="{path}" fill-rule="evenodd" '
                     f'transform="scale({s})" fill="{color}" stroke="{color}" stroke-width="1.2" '
                     'stroke-linejoin="round"/>')
    lines.extend(furniture_symbols(scene["furniture"]))
    for d,sym in zip(plan["doors"],symbols):
        x,y,w = sym["x"]*s,sym["y"]*s,d["width"]
        tag = d["id"]
        sx,sy = d["sx"],d["sy"]
        horizontal = d["axis"]=="x"
        tx,ty = (x,y+w*sy) if horizontal else (x+w*sx,y)
        arc = f'M{x+sx*w:g},{y:g} A{w},{w} 0 0 {int(sx==sy)} {x:g},{y+sy*w:g}'
        for key,path,weight in [('swing',arc,20),('leaf',f'M{x:g},{y:g} L{tx:g},{ty:g}',46)]:
            lines.append(f'<path data-id="{tag}-{key}" data-target="{tag}" data-layer="door" '
                         f'd="{path}" fill="none" stroke="#007b6e" stroke-width="{weight}"/>')
        cx,cy = x+sx*w*.39, y+sy*w*.39
        for layer, text, offset, size in [('text',tag,-12,177),('dim',str(w),144,133)]:
            lines.append(f'<text data-id="{tag}-{layer}" data-layer="{layer}" data-target="{tag}" '
                         f'x="{cx:g}" y="{cy+offset:g}" font-size="{size}" text-anchor="middle" '
                         'font-weight="600" fill="#075d58" stroke="#fff" stroke-width="32" '
                         f'paint-order="stroke" font-family="Arial,sans-serif">{text}</text>')
    margin = round(max(plan["width"],plan["depth"])*.042)
    view = [-margin,-margin,plan["width"]+margin*2,plan["depth"]+margin*2]
    return dict(plan=plan,drawing=dict(svg="".join(lines),count=len(lines),viewBox=view,scene=scene))


def export(plan,shape):
    parts,symbols = geometry(plan,shape)
    return trace_export.write_geometry({**plan["trace"],"doors":symbols},
                                       [(layer,poly) for _,layer,poly in parts], annotate=True)
