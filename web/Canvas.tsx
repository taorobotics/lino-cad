import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Scan, Layers, Minus, Plus, MousePointer2, Ruler, LocateFixed, Check, X } from 'lucide-react'
import { type Drawing, type Plan, type ViewMode, type FitDrag, type FitMove, layers } from './core'
import { doorLabel, label, localSvg, locale, t } from './i18n'
import { GlassMenu } from './shared'

export function diff(a: Drawing, b: Drawing) {
  const parse = (d: Drawing) => {
    const svg = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg">' + d.svg + '</svg>',
      'image/svg+xml',
    )
    return Array.from(svg.documentElement.children)
  }
  const old = parse(a),
    after = parse(b)
  const changed = new Set<string>()
  const furnishing = (el: Element) => el.getAttribute('data-layer') === 'furniture' && el.tagName === 'g'
  const first = new Map(old.filter((el) => !furnishing(el)).map((el) => [el.getAttribute('data-id')!, el]))
  const previous: string[] = []
  for (const el of after) {
    // Suggested furniture is a preview layer, not part of a CAD door revision.
    if (furnishing(el)) continue
    const id = el.getAttribute('data-id')!,
      before = first.get(id)
    first.delete(id)
    if (before?.isEqualNode(el)) continue
    changed.add(id)
    const outline = el.hasAttribute('data-traced')
    if (
      before &&
      !outline &&
      !['dim', 'text', 'wall'].includes(before.getAttribute('data-layer')!) &&
      before.tagName !== 'text'
    )
      previous.push(before.outerHTML)
    // Pixel-space contours have their own transform. Highlight only the
    // measured replacement strip and the moving door, never the full shell.
    if (!outline) el.classList.add('changed')
  }
  for (const key of first.keys()) changed.add(key)
  return {
    count: changed.size,
    svg: after.filter(el=>el.tagName !== 'text').map((el) => el.outerHTML).join('') +
      '<g class="previous">' + previous.join('') + '</g>' +
      after.filter(el=>el.tagName === 'text').map(el=>el.outerHTML).join(''),
  }
}
type Props = {
  plan: Plan
  drawing: Drawing
  original?: Drawing
  comparison?: ReturnType<typeof diff>
  view: ViewMode
  selected?: string
  select: (s?: string) => void
  hidden: string[]
  toggleLayer: (k: string) => void
  canEdit: boolean
  move?: FitMove
  onFurnitureDrag: FitDrag
}
type Point = { x: number; y: number }
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export default function Canvas({
  plan,
  drawing,
  original,
  comparison,
  view,
  selected,
  select,
  hidden,
  toggleLayer,
  canEdit,
  move,
  onFurnitureDrag,
}: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const [zoom, scale] = useState(1),
    [center, pan] = useState<Point | null>(null)
  const [menu, setMenu] = useState(false)
  const [ruler, setRuler] = useState(false),
    [points, mark] = useState<Point[]>([])
  const drag = useRef<{ start: Point; pt: Point; initial: Point; target?: string; fit?: string; moved?: boolean } | undefined>(undefined)
  const [dragging, setDragging] = useState(false)
  const doc = view === 'original' && original ? original : drawing
  const items = doc.scene.furniture
  const visible = plan.kind === 'trace' && !hidden.includes('furniture')
  const fit = visible && selected ? items.find((f) => f.id === selected) : undefined
  const prior = fit && view === 'overlay' ? original?.scene.furniture.find((f) => f.id === selected) : undefined
  const mx = move?.dx || 0, mz = move?.dz || 0
  const [vx, vy, w, h] = doc.viewBox
  const mid = center || { x: vx + w / 2, y: vy + h / 2 }
  const vb = [mid.x - w / 2 / zoom, mid.y - h / 2 / zoom, w / zoom, h / zoom].join(' ')
  const active = plan.doors.find((d) => d.id === selected) || plan.rooms.find((r) => r.id === selected)
    || (fit && { id: fit.id, name: fit.name, x: fit.x + fit.w! / 2, y: fit.z + fit.d! / 2 })
  const previousView = useRef<{ center: Point | null; zoom: number } | null>(null)
  const reset = () => {
    scale(1)
    pan(null)
    mark([])
  }
  function focusOn() {
    if (active) {
      pan({ x: active.x, y: active.y })
      scale(Math.max(1.5, Math.min(4, w / 4750)))
    } else reset()
  }
  useEffect(() => {
    reset()
    setRuler(false)
  }, [plan.width, plan.depth])
  useLayoutEffect(() => {
    // Keep the same crop across original / overlay / revised so a move is visible.
    const door = plan.doors.find((d) => d.id === selected)
    if (comparison && door && !previousView.current) {
      const area = plan.rooms.find((r) => r.id === door.roomId)
      const span = area ? Math.max(5100, area.w + 1450) : Math.max(3700,door.width*4)
      const targetX = area ? (Math.abs(area.x - door.x) < 2300 ? area.x : door.x)
        : door.x + (door.axis === 'y' ? door.sx! * door.width * .46 : 0)
      previousView.current = { center, zoom }
      const rect = ref.current!.getBoundingClientRect()
      const fit = rect.width && rect.height ? Math.max(w, (h * rect.width) / rect.height) : w
      scale(Math.min(6, Math.max(1, fit / Math.min(span, 7200))))
      pan({
        x: targetX,
        y: door.y + (area ? (area.band === 'south' ? 410 : area.band === 'living' ? -1170 : -420)
          : door.axis === 'x' ? door.sy! * door.width * .45 : 0),
      })
      setRuler(false)
      mark([])
    } else if (!comparison && previousView.current) {
      pan(previousView.current.center)
      scale(previousView.current.zoom)
      previousView.current = null
    }
  }, [comparison, selected])
  const language = locale()
  const content = useMemo(
    () => ({ __html: localSvg(view === 'overlay' && comparison ? comparison.svg : doc.svg) }),
    [view, comparison, doc, language],
  )
  useLayoutEffect(() => {
    if (!move || !ref.current) return
    // Keep the original SVG and the wall paths intact throughout the drag.
    const i = items.findIndex(f => f.id === move.id)
    const group = ref.current.querySelector('g[data-id="fit-' + i + '"]')
    if (!group) return
    const matrix = group.getAttribute('transform') || ''
    group.setAttribute('transform', 'translate(' + move.dx + ' ' + move.dz + ') ' + matrix)
    return () => group.setAttribute('transform', matrix)
  }, [move, content, items])
  const toModel = (x: number, y: number) => {
    const matrix = ref.current!.getScreenCTM()!.inverse()
    const point = new DOMPoint(x, y).matrixTransform(matrix)
    return { x: point.x, y: point.y }
  }
  function cancelDrag() {
    if (drag.current?.fit) onFurnitureDrag(drag.current.fit, 0, 0, 'cancel')
    drag.current = undefined
    setDragging(false)
  }
  useEffect(() => {
    if (!dragging) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelDrag()
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('blur', cancelDrag)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', cancelDrag)
    }
  }, [dragging])
  useEffect(() => {
    const node = ref.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      if (drag.current) return
      const f = Math.min(12, Math.max(0.5, zoom * Math.exp(-e.deltaY * 0.0013)))
      const p = toModel(e.clientX, e.clientY)
      pan({ x: p.x + ((mid.x - p.x) * zoom) / f, y: p.y + ((mid.y - p.y) * zoom) / f })
      scale(f)
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [zoom, mid.x, mid.y])
  const selectAt = (p: Point, target?: string) => {
    if (ruler) {
      mark(points.length === 1 ? [points[0], p] : [p])
      return
    }
    if (!canEdit) return
    const door = plan.doors.find(
      (d) => d.axis === 'y' ? Math.abs(p.y - d.y) < d.width/2+95 && Math.abs(p.x-d.x)<250 :
        Math.abs(p.x - d.x) < d.width / 2 + 95 && Math.abs(p.y - d.y) < 250,
    )
    const room = plan.rooms.find((r) => Math.abs(p.x - r.x) <= r.w / 2 && Math.abs(p.y - r.y) <= r.h / 2)
    select(target || door?.id || room?.id)
  }
  const d = plan.doors.find((d) => d.id === selected)
  const r = plan.rooms.find((r) => r.id === selected)
  const toggleRuler = () => {
    setRuler(!ruler)
    mark([])
  }
  return (
    <section className="board">
      <svg
        className={'paper ' + (dragging ? 'grabbing' : '') + (ruler ? ' ruler' : '')}
        viewBox={vb}
        ref={ref}
        aria-label={t('户型图，可拖动家具、平移画布、滚轮缩放，点选门或房间', '平面圖，可拖曳家具、平移畫布、滾輪縮放，點選門或房間', 'Floor plan. Drag furniture or pan the canvas, scroll to zoom, and select doors or rooms.', '平面図。ドラッグで家具や画面を移動、ホイールで拡大縮小、クリックでドアや部屋を選択できます。')}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return
          setMenu(false)
          const hit = (e.target as Element).closest('[data-target]')?.getAttribute('data-target') || undefined
          const piece = canEdit && !ruler && !e.shiftKey && hit?.startsWith('F') ? hit : undefined
          drag.current = {
            start: { x: e.clientX, y: e.clientY },
            pt: toModel(e.clientX, e.clientY),
            initial: mid,
            target: hit,
            fit: piece,
          }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          const a = drag.current
          if (!a || !e.isPrimary || (!a.moved && dist(a.start, { x: e.clientX, y: e.clientY }) <= 4)) return
          a.moved = true
          setDragging(true)
          const f = ref.current!.getScreenCTM()!.a
          if (a.fit) {
            onFurnitureDrag(a.fit, (e.clientX - a.start.x) / f, (e.clientY - a.start.y) / f, 'move')
            return
          }
          pan({
            x: a.initial.x - (e.clientX - a.start.x) / f,
            y: a.initial.y - (e.clientY - a.start.y) / f,
          })
        }}
        onLostPointerCapture={cancelDrag}
        onPointerCancel={cancelDrag}
        onPointerUp={(e) => {
          const a = drag.current
          if (!a || !e.isPrimary) return
          if (!a.moved) selectAt(a.pt, a.target)
          else if (a.fit) {
            const f = ref.current!.getScreenCTM()!.a
            onFurnitureDrag(a.fit, (e.clientX - a.start.x) / f, (e.clientY - a.start.y) / f, 'end')
          }
          drag.current = undefined
          setDragging(false)
        }}
      >
        <style>
          {hidden.map((k) => '.paper [data-layer="' + k + '"]{display:none}').join('') +
            (active && !fit
              ? '.paper [data-target="' +
                active.id +
                '"]:is(path,rect,g){stroke:#008b77}.paper [data-target="' +
                active.id +
                '"]:is(text,rect){fill:#007a6c}'
              : '')}
        </style>
        <rect x={0} y={0} width={plan.width} height={plan.depth} fill="#fff" />
        {r && <rect x={r.x - r.w / 2} y={r.y - r.h / 2} width={r.w} height={r.h} fill="#e3f4ef" />}
        {d && view !== 'original' && plan.kind === 'trace' && (
          <rect x={d.x - (d.axis === 'x' ? d.width/2 : d.sx! < 0 ? d.width : 0) - 170}
                y={d.y - (d.axis === 'y' ? d.width/2 : d.sy! < 0 ? d.width : 0) - 170}
                width={d.width+340} height={d.width+340} rx="125" fill="#e3f6f0" stroke="#007869"
                strokeWidth="14" strokeDasharray="54 38" />
        )}
        {d && view !== 'original' && plan.kind !== 'trace' && (
          <rect
            x={d.x - d.width / 2 - 290}
            y={
              d.y -
              (d.roomId === 'R01' || plan.rooms.find((i) => i.id === d.roomId)?.band === 'north'
                ? d.width + 180
                : 132)
            }
            width={d.width + 580}
            height={d.width + 320}
            rx="155"
            fill="#e3f6f0"
            stroke="#007869"
            strokeWidth="16"
            strokeDasharray="54 38"
          />
        )}
        <g dangerouslySetInnerHTML={content} />
        {visible && canEdit && !ruler && items.map(item => item.id && item.kind !== 'rug' && (
          <rect key={item.id} className="fit-hit" data-target={item.id} data-kind={item.kind}
            x={item.x + (move?.id === item.id ? mx : 0)} y={item.z + (move?.id === item.id ? mz : 0)}
            width={item.w} height={item.d} fill="transparent" aria-label={label(item.name || '家具') + ' ' + item.id} />
        ))}
        {prior && <rect className="fit-before" pointerEvents="none" x={prior.x} y={prior.z}
          width={prior.w} height={prior.d} fill="none" rx="40" stroke="#c3693c"
          strokeWidth={2} vectorEffect="non-scaling-stroke" strokeDasharray="5 4" />}
        {fit && <rect className="fit-active" pointerEvents="none" x={fit.x + mx - 30} y={fit.z + mz - 30}
          width={fit.w! + 60} height={fit.d! + 60} fill="#06977b" fillOpacity=".12" rx="60"
          stroke="#008a73" strokeWidth={2} vectorEffect="non-scaling-stroke" />}
        {points.length === 2 && (
          <line
            x1={points[0].x}
            y1={points[0].y}
            x2={points[1].x}
            y2={points[1].y}
            stroke="#cc562c"
            strokeWidth={26 / zoom}
          />
        )}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={62 / zoom}
            fill="#cc562c"
            stroke="#fff"
            strokeWidth={14 / zoom}
          />
        ))}
      </svg>
      <div className="canvas-tools">
        <div className="toolgroup" onKeyDown={e => {
          if (e.key === 'Escape' && menu) {
            e.stopPropagation()
            setMenu(false)
            e.currentTarget.querySelector<HTMLButtonElement>('[aria-expanded]')?.focus()
          }
        }}>
          <button
            className={ruler ? '' : 'chosen'}
            onClick={() => {
              setRuler(false)
              mark([])
            }}
            aria-label={t('选择对象', '選取物件', 'Select object', 'オブジェクトを選択')}
            title={t('选择对象', '選取物件', 'Select object', 'オブジェクトを選択')}
          >
            <MousePointer2 />
          </button>
          <button className={ruler ? 'chosen' : ''} onClick={toggleRuler} aria-label={t('量距', '測距', 'Measure distance', '距離を測定')} title={t('量距', '測距', 'Measure distance', '距離を測定')}>
            <Ruler />
          </button>
          <button
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
            className={menu ? 'chosen' : ''}
            title={t('图层', '圖層', 'Layers', 'レイヤー')}
            aria-label={t('图层', '圖層', 'Layers', 'レイヤー')}
          >
            <Layers />
          </button>
          <GlassMenu open={menu} className="floating-menu layerlist">
              {Object.entries(plan.kind === 'trace'
                ? {
                    wall: layers.wall,
                    window: t('窗线', '窗線', 'Window lines', '窓の線'),
                    door: layers.door,
                    detail: t('细部线条', '細部線條', 'Details', '詳細線'),
                    ...(doc.scene.furniture.length ? { furniture: t('家具示意', '家具示意', 'Suggested furniture', '家具の配置例') } : {}),
                    dim: t('门洞宽度', '門洞寬度', 'Opening widths', '開口幅'),
                    text: t('门编号', '門編號', 'Door IDs', 'ドア番号'),
                  }
                : layers).map(([k, name]) => (
                <button key={k} aria-pressed={!hidden.includes(k)} onClick={() => toggleLayer(k)}>
                  <span className={'check ' + (!hidden.includes(k) ? 'on' : '')}>
                    {!hidden.includes(k) && <Check size={13} />}
                  </span>
                  {label(name)}
                </button>
              ))}
          </GlassMenu>
        </div>
        <div className="toolgroup zoom-tools">
          <button onClick={() => scale(Math.max(0.5, zoom / 1.25))} aria-label={t('缩小', '縮小', 'Zoom out', '縮小')}>
            <Minus />
          </button>
          <button className="percent" onClick={reset} title={t('适合窗口', '符合視窗大小', 'Fit to view', '全体を表示')}>
            {Math.round(zoom * 100)}%
          </button>
          <button onClick={() => scale(Math.min(12, zoom * 1.25))} aria-label={t('放大', '放大', 'Zoom in', '拡大')}>
            <Plus />
          </button>
          <button title={t('适合窗口', '符合視窗大小', 'Fit to view', '全体を表示')} onClick={reset}>
            <Scan />
          </button>
        </div>
      </div>
      <div className="board-bottom">
        {ruler ? (
          <button onClick={toggleRuler}>
            <Ruler />
            {points.length === 2
              ? t('约 ', '約 ', 'Approx. ', '約 ') + dist(points[0], points[1]).toFixed(1) + ' mm'
              : points.length
                ? t('点击终点', '點選終點', 'Select end point', '終点を指定')
                : t('点击起点', '點選起點', 'Select start point', '始点を指定')}
            <X />
          </button>
        ) : active ? (
          <button onClick={focusOn}>
            <LocateFixed />
            {active.id?.startsWith('D') ? doorLabel(active.name || '') : label(active.name || '')} · {active.id}　{t('定位', '定位', 'Locate', '中央に表示')}
          </button>
        ) : (
          <span>{comparison ? t('虚线为原位，绿色为改动', '虛線為原位，綠色為變更', 'Dashed · original　Green · revised', '破線は元の位置、緑は変更後') : visible && items.length ? t('拖动家具 · 空白处平移', '拖曳家具 · 空白處平移', 'Drag furniture · Drag empty space to pan', '家具をドラッグ · 余白で画面移動') : plan.kind === 'trace' ? t('点选门或编号 · 拖动画布平移', '點選門或編號 · 拖曳畫布平移', 'Select door or ID · Drag to pan', 'ドアか番号を選択 · ドラッグで移動') : t('点选门或房间 · 拖动画布平移', '點選門或房間 · 拖曳畫布平移', 'Select door or room · Drag to pan', 'ドアか部屋を選択 · ドラッグで移動')}</span>
        )}
        <span>{doc.count}{t(' 图元', ' 圖元', ' entities', ' 要素')}　/　mm</span>
      </div>
    </section>
  )
}
