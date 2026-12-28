"""Locate linear bands without moving or completing any walls."""
from __future__ import annotations
import cv2 as cv
import numpy as np

from .trace_doors import detect_doors
from .trace_input import data_url


def quadrant(d):
    return {(1,1):0, (-1,1):90, (-1,-1):180, (1,-1):270}[d['sx'],d['sy']]


def clear_symbol(mask,d):
    x,y,r = round(d['x']),round(d['y']),round(d['r'])
    angle = quadrant(d)
    cv.ellipse(mask,(x,y),(r,r),0,angle,angle+90,0,8)
    dx,dy = (r*d['sx'],0) if d['axis']=='y' else (0,r*d['sy'])
    cv.line(mask,(x,y),(x+dx,y+dy),0,max(7,round(r*.077)))


def _groups(values, gap):
    if len(values):
        yield from np.split(values, 1+np.flatnonzero(np.diff(values)>gap))


def _bands(mask):
    # Sweep along the drawing, grouping parallel strips. Short gaps produced by
    # perpendicular joins must not merge adjacent windows across a jamb.
    active = cv.morphologyEx(mask,cv.MORPH_OPEN,np.ones((1,47),np.uint8))
    starts = {}
    for x in range(active.shape[1]+1):
        present = set()
        if x<active.shape[1]:
            profile = active[:,x]
            runs = np.flatnonzero(np.diff(np.r_[0,profile,0]))
            items = [(a,b) for a,b in zip(runs[::2],runs[1::2]) if b-a<=11]
            if len(items)>1:
                centers = np.array([(a+b)//2 for a,b in items])
                for group in _groups(centers, 39):
                    if len(group)<2:
                        continue
                    for i in range(len(group)-1):
                        a,b = map(int,group[i:i+2])
                        if 5<=b-a<=39:
                            key = (a,b)
                            # Adjacent scan lines often jitter one pixel in JPEGs.
                            for old in starts:
                                if abs(old[0]-a)<=2 and abs(old[1]-b)<=2:
                                    key = old
                                    break
                            present.add(key)
                            if key not in starts:
                                starts[key]=[x,x]
                            starts[key][1]=x
        for key,(lo,hi) in list(starts.items()):
            if key not in present and (x-hi>7 or x==active.shape[1]):
                del starts[key]
                if hi-lo>=46:
                    yield lo,hi,*key


def candidates(mask, doors):
    # Closely stacked rectangular voids identify a framed window even when a
    # counter or a short plumbing symbol touches one of the parallel strokes.
    _,_,stats,_ = cv.connectedComponentsWithStats(255-mask, connectivity=4)
    slots = {}
    for x,y,w,h,area in stats[1:].tolist():
        if min(w,h)<2 or min(w,h)>15 or max(w,h)<64 or area<.91*w*h:
            continue
        axis = 'x' if w>h else 'y'
        u,v,l,t = (x,y,w,h) if w>h else (y,x,h,w)
        slots.setdefault((axis,u,l),[]).append((v,t))
    framed = []
    for (axis,x,length),lines in slots.items():
        for group in _groups(np.array(sorted(v for v,t in lines)), 18):
            if len(group)<2:
                continue
            a,b = int(group[0])-2,int(group[-1])+dict(lines)[group[-1]]+1
            framed.append((axis,x-2,x+length+1,a,b,len(group)+1))
    spans = []
    for axis,view in [('x',mask),('y',mask.T)]:
        groups = []
        for x,end,a,b in sorted(_bands(view),key=lambda t:t[2]):
            for group in groups:
                xx,ee,aa,bb,rows = group
                if abs(bb-a)<=3 and min(end,ee)-max(x,xx)>.70*min(end-x,ee-xx) and b-aa<=56:
                    group[0], group[1] = max(x,xx), min(end,ee)
                    group[3] = b
                    rows.add(b)
                    break
            else:
                groups.append([x,end,a,b,{a,b}])
        for x,end,a,b,rows in groups:
            length = end-x
            if length<68 or (b-a<=7 and length<108):
                continue
            # Door sills are paired lines too. Keep them with the door frame.
            for d in doors:
                if d['axis']!=axis:
                    continue
                pos = d[axis]
                hinge = d['y' if axis=='x' else 'x']
                tip = pos + d['r']*d['s'+axis]
                if abs(hinge-(a+b)/2)<24 and min(end,max(pos,tip))-max(x,min(pos,tip))>.65*length:
                    break
            else:
                pos = None
            if pos is not None:
                continue
            hint = 'wall'
            if len(rows)>=3 and (b-a)/(len(rows)-1)<=15 and length>=70:
                hint = 'window'
            elif b-a<10 or length<65:
                hint = 'detail'
            box = [x,a,end,b] if axis=='x' else [a,x,b,end]
            spans.append(dict(box=box,axis=axis,lines=len(rows),hint=hint))
    for axis,x,end,a,b,n in framed:
        def duplicate(s):
            p,q,r,t=s['box']
            if s['axis']!=axis:
                return False
            if axis=='y':
                p,q,r,t=q,p,t,r
            return min(r,end)-max(p,x)>.6*min(r-p,end-x) and min(b,t)>max(a,q)
        spans = [s for s in spans if not duplicate(s)]
        spans.append(dict(box=[x,a,end,b] if axis=='x' else [a,x,b,end],axis=axis,lines=n,hint='window'))
    spans.sort(key=lambda t: -max(t['box'][2]-t['box'][0],t['box'][3]-t['box'][1]))
    return [dict(id=str(i+1),**s) for i,s in enumerate(spans[:60])]


def analyze(mask):
    # Budget contour complexity before running the circle and line detectors.
    if len(cv.findContours(mask,cv.RETR_LIST,cv.CHAIN_APPROX_SIMPLE)[0]) > 6000:
        raise ValueError("图面细节过多，请先裁掉文字、阴影和照片，只保留单套户型。")
    h,w = mask.shape
    doors = [d for d in detect_doors(mask)
             if 0 <= d["x"]+d["sx"]*d["r"] < w and 0 <= d["y"]+d["sy"]*d["r"] < h]
    if len(doors)>64:
        raise ValueError("检测到过多圆弧，请缩小到单套房屋。")
    linework = mask.copy()
    for d in doors:
        clear_symbol(linework,d)
    thick = cv.morphologyEx(linework,cv.MORPH_OPEN,np.ones((15,15),np.uint8))
    thin = cv.subtract(linework,thick)
    return doors,thick,thin,candidates(thin,doors)


def numbered(image,spans):
    marked = image.copy()
    occupied = []
    for s in spans:
        x,y,u,v = s["box"]
        col = (177,74,15)
        cv.rectangle(marked,(x-2,y-2),(u+2,v+2),col,1)
        for offset in (-24,24,-45,45,0):
            cx = (x+u)//2 + (offset if s['axis']=='y' else 0)
            cy = (y+v)//2 + (offset if s['axis']=='x' else 0)
            if not 17<=cx<image.shape[1]-17 or not 16<=cy<image.shape[0]-16:
                continue
            if all(abs(cx-j)>36 or abs(cy-k)>30 for j,k in occupied):
                break
        occupied.append((cx,cy))
        cv.line(marked,(cx,cy),((x+u)//2,(y+v)//2),col,1)
        cv.rectangle(marked,(cx-15,cy-12),(cx+15,cy+12),col,-1)
        cv.putText(marked,s['id'],(cx-6*len(s['id']),cy+6),cv.FONT_HERSHEY_SIMPLEX,.56,(255,255,255),2,cv.LINE_AA)
    return data_url(marked)
