import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import {
  ArrowLeft,
  Box,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Crop,
  Download,
  Eye,
  EyeOff,
  Hand,
  Layers2,
  LoaderCircle,
  Maximize,
  Minus,
  Move,
  Plus,
  Ruler,
  ScanLine,
  Scan,
  Sparkles,
  X,
} from 'lucide-react'
import { api, errorText, saveFile } from './core'
import { Access } from './shared'
import './trace.css'

type Box = [number, number, number, number]
type Point = { x: number; y: number }
type Preview = { page: number; pages: number; image: string; width: number; height: number; box: Box }
type Result = {
  image: string
  svg: string
  counts: Record<string, number>
  notes: string[]
  model: string
  drawing: { width: number; height: number; mmPerPixel: number; paths: Record<string,number[][][]> }
}
type Tool = 'crop' | 'measure' | 'pan'
const layers = { wall: '墙体', window: '窗线', door: '门与开启线', detail: '细部线条' }
type TraceLayer = 'wall' | 'window' | 'detail'
// Each non-door path has exactly one matching CAD polygon, including holes.
// Move both representations together. Edits never need another API call.
function reassign(r: Result, pos: Point, layer: TraceLayer, hidden: string[]) {
  const doc = new DOMParser().parseFromString(r.svg, 'image/svg+xml')
  const ctx = document.createElement('canvas').getContext('2d')!
  const x = pos.x * r.drawing.width, y = pos.y * r.drawing.height
  const groups = Array.from(doc.querySelectorAll<SVGGElement>('[data-layer]')).reverse()
  const dest = groups.find(g => g.dataset.layer === layer)!
  for (const tolerance of [1, 7]) {
    ctx.lineWidth = tolerance
    for (const group of groups) {
      const source = group.dataset.layer!
      if (source === 'door' || hidden.includes(source)) continue
      for (const [i,path] of Array.from(group.children).entries()) {
        const shape = new Path2D(path.getAttribute('d')!)
        if (!ctx.isPointInPath(shape,x,y,'evenodd') && !ctx.isPointInStroke(shape,x,y)) continue
        if (source === layer) return r
        const paths = {...r.drawing.paths}
        paths[layer] = [...paths[layer],paths[source][i]]
        paths[source] = paths[source].filter((_,j) => j !== i)
        dest.appendChild(path)
        const counts = {...r.counts, [source]:paths[source].length,[layer]:paths[layer].length}
        return {...r, drawing:{...r.drawing, paths},counts,svg:new XMLSerializer().serializeToString(doc.documentElement)}
      }
    }
  }
}
const full: Box = [0, 0, 1, 1]
const fit = { x: 0.5, y: 0.5, zoom: 1 }
const pct = (n: number) => n * 100 + '%'
const limit = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))
const spanOf = (marks: Point[]) => (marks.length === 2 ? Math.abs(marks[1].x - marks[0].x) : 0)
const metric = (n: number) => Math.round(n).toLocaleString('en-US')

function Pager({ data, open }: { data: Preview; open: (page: number) => void }) {
  const { page, pages } = data
  const [value, change] = useState(String(page))
  if (pages <= 1)
    return (
      <span className="tr-dim">
        {data.width} × {data.height} px
      </span>
    )
  const go = () => {
    const target = limit(Math.round(+value || page), 1, pages)
    change(String(target))
    if (target !== page) open(target)
  }
  return (
    <div className="tr-group tr-pager">
      <button title="上一页" onClick={() => open(page - 1)} disabled={page === 1}>
        <ChevronLeft />
      </button>
      <input
        type="text"
        aria-label="PDF 页码"
        inputMode="numeric"
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => change(e.target.value.replace(/\D/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={go}
      />
      <span>/ {pages}</span>
      <button title="下一页" onClick={() => open(page + 1)} disabled={page === pages}>
        <ChevronRight />
      </button>
    </div>
  )
}

type Selection = {
  box: Box
  marks: Point[]
  setBox: (box: Box) => void
  setMarks: (marks: Point[]) => void
}
type Drag = { id: number; start: Point; box: Box; action: string; camera: typeof fit }

function Sheet({
  preview,
  result,
  vector,
  tool,
  selection,
  overlay,
  opacity,
  camera,
  view,
  index,
  correct,
}: {
  preview: Preview
  result?: Result
  vector: string
  tool: Tool
  selection: Selection
  overlay: boolean
  opacity: number
  camera: typeof fit
  view: (v: typeof fit) => void
  index: number
  correct?: (pos: Point) => void
}) {
  const { box, marks, setBox, setMarks } = selection
  const { width, height } = result?.drawing || preview
  const paper = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [x, y, right, bottom] = box
  const [first, last] = marks
  const pan = tool === 'pan' || !!result
  const hasVector = !!result && (overlay || index === 1)
  const label = overlay ? '叠图比对' : index ? '矢量图' : '原图'
  const selectionStyle = { left: pct(x), top: pct(y), width: pct(right - x), height: pct(bottom - y) }
  function arrow(e: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return
    e.preventDefault()
    const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
    const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
    if (pan) {
      view({
        ...camera,
        x: limit(camera.x + dx / (10 * camera.zoom)),
        y: limit(camera.y + dy / (10 * camera.zoom)),
      })
    } else if (tool === 'crop') {
      const u = limit((dx * (e.shiftKey ? 10 : 1)) / width, -x, 1 - right)
      const v = limit((dy * (e.shiftKey ? 10 : 1)) / height, -y, 1 - bottom)
      setBox([x + u, y + v, right + u, bottom + v])
    }
  }
  const point = (e: { clientX: number; clientY: number }) => {
    const r = paper.current!.getBoundingClientRect()
    return { x: limit((e.clientX - r.left) / r.width), y: limit((e.clientY - r.top) / r.height) }
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return
    const target = e.target as HTMLElement
    if (!pan && !paper.current?.contains(target)) return
    const start = point(e)
    if (correct && hasVector && paper.current?.contains(target)) {
      correct(start)
      return
    }
    if (!pan && tool === 'measure') {
      setMarks(marks.length === 1 ? [first, start] : [start])
      return
    }
    const action = pan ? 'pan' : target.closest<HTMLElement>('[data-handle]')?.dataset.handle || 'new'
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      id: e.pointerId,
      action,
      start: pan ? { x: e.clientX, y: e.clientY } : start,
      box,
      camera,
    }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const { start, action } = d
    const rect = paper.current!.getBoundingClientRect()
    if (action === 'pan') {
      view({
        ...d.camera,
        x: limit(d.camera.x - (e.clientX - start.x) / rect.width),
        y: limit(d.camera.y - (e.clientY - start.y) / rect.height),
      })
      return
    }
    const pos = point(e)
    const [a, b, c, f] = d.box
    const dx = pos.x - start.x,
      dy = pos.y - start.y
    if (action === 'new') {
      if (Math.abs(dx) < 0.015 || Math.abs(dy) < 0.015) return
      setBox([
        Math.min(start.x, pos.x),
        Math.min(start.y, pos.y),
        Math.max(start.x, pos.x),
        Math.max(start.y, pos.y),
      ])
    } else if (action === 'move') {
      const u = limit(dx, -a, 1 - c),
        v = limit(dy, -b, 1 - f)
      setBox([a + u, b + v, c + u, f + v])
    } else {
      setBox([
        action.includes('w') ? limit(a + dx, 0, c - 0.015) : a,
        action.includes('n') ? limit(b + dy, 0, f - 0.015) : b,
        action.includes('e') ? limit(c + dx, a + 0.015) : c,
        action.includes('s') ? limit(f + dy, b + 0.015) : f,
      ])
    }
  }
  return (
    <div
      className="tr-sheet"
      data-tool={correct && hasVector ? 'correct' : pan ? 'pan' : tool}
      onPointerDown={down}
      onPointerMove={move}
      tabIndex={0}
      role="group"
      aria-label={pan ? '方向键平移' + label : '户型选区，方向键微调位置'}
      onKeyDown={arrow}
      onWheel={(e) => {
        if (e.ctrlKey || !e.deltaY || !paper.current) return
        const anchor = point(e)
        const zoom = limit(camera.zoom * Math.exp(-e.deltaY * 0.0018), 1, 12)
        const ratio = camera.zoom / zoom
        view(
          zoom === 1
            ? fit
            : {
                zoom,
                x: anchor.x + (camera.x - anchor.x) * ratio,
                y: anchor.y + (camera.y - anchor.y) * ratio,
              },
        )
      }}
      onLostPointerCapture={() => {
        drag.current = null
      }}
      onPointerCancel={() => {
        drag.current = null
      }}
    >
      <div
        className="tr-paper"
        ref={paper}
        style={{
          aspectRatio: width + ' / ' + height,
          width: 'min(' + 100 * camera.zoom + 'cqw, ' + (100 * camera.zoom * width) / height + 'cqh)',
          transform: 'translate(' + pct(-camera.x) + ',' + pct(-camera.y) + ')',
        }}
      >
        {(!hasVector || overlay) && (
          <img
            alt="原图"
            src={result?.image || preview.image}
            style={{ opacity: overlay ? opacity / 100 : 1 }}
          />
        )}
        {hasVector && vector && <img alt="识别后的矢量图" src={vector} />}
        {!result && (
          <>
            <div className="tr-shade">
              <i style={selectionStyle} />
            </div>
            <div className="tr-box" style={selectionStyle}>
              {tool === 'crop' && (
                <>
                  {['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => (
                    <i
                      key={h}
                      data-handle={h}
                      style={{
                        left: h.includes('w') ? 0 : h.includes('e') ? '100%' : '50%',
                        top: h.includes('n') ? 0 : h.includes('s') ? '100%' : '50%',
                        cursor: h + '-resize',
                      }}
                    />
                  ))}
                  <i data-handle="move" title="移动选区">
                    <Move />
                  </i>
                </>
              )}
            </div>
            {first && (
              <div
                className="tr-measure"
                style={{
                  left: pct(Math.min(first.x, last?.x ?? 1)),
                  top: pct(first.y),
                  width: pct(spanOf(marks)),
                }}
              >
                <i />
                {last && <i />}
              </div>
            )}
          </>
        )}
      </div>
      {result && <span className="tr-label">{label}</span>}
    </div>
  )
}

function filterLayers(svg: string, hidden: string[]) {
  if (!hidden.length) return svg
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  for (const el of doc.querySelectorAll('[data-layer]')) {
    if (hidden.includes(el.getAttribute('data-layer')!)) el.remove()
  }
  return new XMLSerializer().serializeToString(doc.documentElement)
}

export default function Trace({
  file,
  close,
  aiName,
}: {
  file: File
  close: () => void
  aiName?: string
}) {
  const { access, openResult } = useContext(Access)
  const dialog = useRef<HTMLDialogElement>(null)
  const job = useRef<AbortController | null>(null)
  const [preview, show] = useState<Preview>()
  const [result, finish] = useState<Result>()
  const [busy, wait] = useState('正在读取图纸')
  const [error, warn] = useState('')
  const [box, setBox] = useState<Box>(full)
  const [tool, choose] = useState<Tool>('crop')
  const [marks, setMarks] = useState<Point[]>([])
  const [mm, calibrate] = useState('')
  const [camera, view] = useState(fit)
  const [overlay, stack] = useState(false)
  const [opacity, fade] = useState(45)
  const [hidden, hide] = useState<string[]>([])
  const [paint, setPaint] = useState<TraceLayer>()
  const [undo, keep] = useState<Result[]>([])
  const [editNote, note] = useState('')
  function correct(pos: Point) {
    if (!result || !paint) return
    const next = reassign(result, pos, paint, hidden)
    if (!next) return note('没选中轮廓，请放大后点击线条。')
    if (next === result) return note('已在所选图层。')
    keep([...undo.slice(-14),result])
    hide(hidden.filter(k => k !== paint))
    finish(next)
    note('已移入' + layers[paint] + '。')
  }
  const [vector, setVector] = useState('')
  const [realWidth, setRealWidth] = useState('')
  const svg = useMemo(() => filterLayers(result?.svg || '', hidden), [result, hidden])
  const span = spanOf(marks) || box[2] - box[0]
  const scale = result?.drawing.mmPerPixel || 0
  const invalid = marks.length === 1 || (marks.length === 2 && spanOf(marks) < 0.005)
  const badWidth = mm !== '' && (!Number.isInteger(+mm) || +mm <= 0 || +mm > 1_000_000)
  const fileName = file.name.replace(/\.[^.]+$/, '') + '-P' + preview?.page

  useEffect(() => {
    if (!svg) return
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    setVector(url)
    return () => URL.revokeObjectURL(url)
  }, [svg])

  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    load(1)
    return () => {
      job.current?.abort()
      el.close()
    }
  }, [file])

  async function request(label: string, run: (signal: AbortSignal) => Promise<void>) {
    job.current?.abort()
    const controller = new AbortController()
    job.current = controller
    wait(label)
    warn('')
    try {
      await run(controller.signal)
    } catch (e) {
      if (!controller.signal.aborted) warn(errorText(e))
    } finally {
      if (job.current === controller) wait('')
    }
  }
  function load(page: number) {
    request('正在读取第 ' + page + ' 页', async (signal) => {
      const next = await api<Preview>('trace/preview?page=' + page, file, signal)
      if (signal.aborted) return
      show(next)
      setBox(next.box || full)
      setMarks([])
      calibrate('')
      choose('crop')
      view(fit)
    })
  }
  function run(ai: boolean) {
    if (!preview || busy || invalid || badWidth) return
    const query =
      'trace/run?page=' +
      preview.page +
      '&box=' +
      box.join(',') +
      '&mm=' +
      (+mm || 0) +
      '&span=' +
      span +
      '&ai=' +
      (ai ? 1 : 0)
    request(ai ? '正在用 AI 还原选区' : '正在提取图纸线条', async (signal) => {
      const r = await api<Result>(query, file, signal, ai ? access : undefined)
      if (signal.aborted) return
      finish(r)
      setRealWidth('')
      view(fit)
      hide([])
      stack(window.innerWidth < 700)
    })
  }
  function openStudio() {
    if (!result || busy) return
    if (!scale && (!Number.isInteger(+realWidth) || +realWidth <= 0)) {
      warn('进入 3D 工作台前，请填写整个选框的实际宽度，或返回选区使用两点校准。')
      return
    }
    request('正在按原图构建墙体和门窗', async signal => {
      const raw = {...result.drawing, mmPerPixel: scale || +realWidth / result.drawing.width}
      const response = await api('trace/studio', raw, signal)
      if (!signal.aborted) openResult(response, fileName + ' · 原图')
    })
  }
  function download(type: string) {
    if (!result) return
    const name = fileName + '.' + type
    if (type === 'dxf') {
      request('正在生成 DXF', async (signal) => {
        const blob = await api<Blob>('trace/export', result.drawing, signal)
        if (!signal.aborted) saveFile(name, blob)
      })
    } else if (type === 'svg') saveFile(name, new Blob([svg], { type: 'image/svg+xml' }))
    else
      saveFile(name, new Blob([JSON.stringify(result.drawing, null, 2)], { type: 'application/json' }))
  }
  function zoom(factor: number) {
    const z = limit(camera.zoom * factor, 1, 12)
    view(z <= 1 ? fit : { ...camera, zoom: z })
  }
  function back() {
    keep([])
    setPaint(undefined)
    note('')
    finish(undefined)
    view(fit)
    choose('crop')
    warn('')
  }
  const canRun = !invalid && !badWidth && (!marks.length || +mm > 0)
  const hint = result
    ? paint ? '点击矢量线条修正分层' : '拖动平移 · 同步缩放'
    : tool === 'measure'
      ? ['点击水平尺寸线两端', '请点选另一端', mm ? '再次点击可重新取点' : '请填写两点实际距离'][
          marks.length
        ]
      : tool === 'pan'
        ? '拖动平移图纸'
        : '拖动框选 · 拉动边角微调'
  const selection = { box, marks, setBox, setMarks }
  return (
    <dialog ref={dialog} className="trace" aria-labelledby="tr-title" onCancel={close}>
      <header className="tr-head">
        <ScanLine />
        <h2 id="tr-title">原图还原</h2>
        <span title={file.name}>{file.name}</span>
        <div className="tr-steps">
          <button className={!result ? 'active' : ''} onClick={back} disabled={!!busy || !result}>
            <b>1</b>选取范围
          </button>
          <ChevronRight />
          <span className={result ? 'active' : ''}>
            <b>2</b>核对结果
          </span>
        </div>
        <button title="关闭原图还原" aria-label="关闭原图还原" onClick={close}>
          <X />
        </button>
      </header>
      {preview && (
        <div className="tr-layout" inert={!!busy}>
          <section className="tr-work">
            <div className="tr-toolbar">
              {!result ? (
                <>
                  <Pager key={preview.page} data={preview} open={load} />
                  <div className="tr-group">
                    <button
                      title="框选户型"
                      aria-pressed={tool === 'crop'}
                      onClick={() => choose('crop')}
                    >
                      <Crop />
                      框选
                    </button>
                    <button title="平移图纸" aria-pressed={tool === 'pan'} onClick={() => choose('pan')}>
                      <Hand />
                    </button>
                    <button
                      title="水平两点校准"
                      aria-pressed={tool === 'measure'}
                      onClick={() => choose('measure')}
                    >
                      <Ruler />
                      校准
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="tr-group">
                    <button aria-pressed={!overlay} onClick={() => stack(false)}>
                      <Columns2 />
                      并排
                    </button>
                    <button aria-pressed={overlay} onClick={() => stack(true)}>
                      <Layers2 />
                      叠图
                    </button>
                  </div>
                  {overlay && (
                    <label className="tr-opacity">
                      原图
                      <input
                        aria-label="原图不透明度"
                        type="range"
                        min="0"
                        max="100"
                        value={opacity}
                        onChange={(e) => fade(+e.target.value)}
                      />
                      {opacity}%
                    </label>
                  )}
                </>
              )}
            </div>
            <div className="tr-board">
              {(result && !overlay ? [0, 1] : [0]).map((index) => (
                <Sheet
                  key={index}
                  {...{
                    preview,
                    result,
                    vector,
                    tool,
                    selection,
                    overlay: !!result && overlay,
                    opacity,
                    camera,
                    view,
                    index,
                    correct: paint ? correct : undefined,
                  }}
                />
              ))}
            </div>
            <div className="tr-foot">
              <span>{hint}</span>
              <div className="tr-group">
                <button title="缩小" disabled={camera.zoom <= 1} onClick={() => zoom(1 / 1.4)}>
                  <Minus />
                </button>
                <button title="复位" onClick={() => view(fit)}>
                  {Math.round(camera.zoom * 100)}%
                </button>
                <button title="放大" disabled={camera.zoom >= 12} onClick={() => zoom(1.4)}>
                  <Plus />
                </button>
                <button title="适应画布" onClick={() => view(fit)}>
                  <Scan />
                </button>
                {!result && (
                  <button
                    title="放大选区"
                    onClick={() =>
                      view({
                        x: (box[0] + box[2]) / 2,
                        y: (box[1] + box[3]) / 2,
                        zoom: limit(0.93 / Math.max(box[2] - box[0], box[3] - box[1]), 1, 12),
                      })
                    }
                  >
                    <Maximize />
                  </button>
                )}
              </div>
            </div>
          </section>
          <aside className="tr-options" key={result ? 'done' : 'query'}>
            <section>
              {!result ? (
                <>
                  <h3>识别范围</h3>
                  <p>选中完整户型，避开标题、表格和图例。</p>
                  <div className="tr-choice">
                    <button
                      onClick={() => {
                        setBox(preview.box || full)
                        choose('crop')
                        view(fit)
                      }}
                    >
                      <ScanLine />
                      推荐选区
                    </button>
                    <button
                      onClick={() => {
                        setBox(full)
                        choose('crop')
                        view(fit)
                      }}
                    >
                      整页
                    </button>
                  </div>
                  <hr />
                  <h3>
                    尺寸校准 <small>选填</small>
                  </h3>
                  <label className="tr-field">
                    {marks.length ? '两点间的水平距离' : '选框实际宽度'}
                    <div>
                      <input
                        type="number"
                        min={1}
                        max={1_000_000}
                        step={1}
                        inputMode="numeric"
                        value={mm}
                        placeholder="未校准"
                        onChange={(e) => calibrate(e.target.value)}
                      />
                      <span>mm</span>
                    </div>
                  </label>
                  <div className="tr-links">
                    <button
                      onClick={() => {
                        choose('measure')
                        setMarks([])
                      }}
                    >
                      <Ruler />
                      {marks.length ? '重新取点' : '在图上选两点'}
                    </button>
                    {(marks.length > 0 || tool === 'measure') && (
                      <button
                        onClick={() => {
                          setMarks([])
                          choose('crop')
                        }}
                      >
                        改用框宽
                      </button>
                    )}
                  </div>
                  <p aria-live="polite">
                    {badWidth
                      ? '请填写 1 到 1,000,000 之间的整数毫米。'
                      : marks.length === 1
                        ? '再点一下水平尺寸线的另一端。'
                        : invalid
                          ? '两点过近，请重新取点。'
                          : marks.length === 2
                            ? '请填写这段尺寸的实际长度，按水平投影换算。'
                            : tool === 'measure'
                              ? '依次点选一条水平尺寸线的两端。'
                              : '未校准时，DXF 按像素导出。'}
                  </p>
                </>
              ) : (
                <>
                  <button className="tr-back" onClick={back}>
                    <ArrowLeft />
                    重新框选
                  </button>
                  <h3>
                    识别结果 <small>{result.model || '免费识别'}</small>
                  </h3>
                  <strong className="tr-size">
                    {metric(result.drawing.width * (scale || 1))} ×{' '}
                    {metric(result.drawing.height * (scale || 1))} {scale ? 'mm' : 'px'}
                  </strong>
                  <p>
                    {!scale
                      ? '选区未校准，DXF 按像素导出。'
                      : marks.length === 2
                        ? '按两点间距 ' + metric(+mm) + ' mm 换算。选区尺寸包含边缘留白。'
                        : '按输入的框宽换算选区尺寸。'}
                  </p>
                  <hr />
                  <h3>图层 <small>点击显示或隐藏</small></h3>
                  <div className="tr-layers">
                    {Object.entries(layers).map(([id, title]) => (
                      <button
                        key={id}
                        aria-pressed={!hidden.includes(id)}
                        data-id={id}
                        onClick={() =>
                          hide(hidden.includes(id) ? hidden.filter((k) => k !== id) : [...hidden, id])
                        }
                      >
                        <i />
                        {title}
                        <span>{result.counts[id] || 0}{id === 'door' ? ' 扇' : ' 组'}</span>
                        {hidden.includes(id) ? <EyeOff /> : <Eye />}
                      </button>
                    ))}
                  </div>
                  <div className="tr-repair">
                    <button onClick={() => { setPaint(paint ? undefined : 'wall'); note('') }}>
                      {paint ? '完成修正' : '修正分层'}
                    </button>
                    {!!undo.length && <button onClick={() => {
                      finish(undo[undo.length-1])
                      keep(undo.slice(0,-1))
                      note('已撤销上一次修正。')
                    }}>撤销</button>}
                  </div>
                  {paint && <>
                    <div className="tr-group">
                      {(['wall','window','detail'] as const).map(k =>
                        <button key={k} aria-pressed={paint===k} onClick={() => {setPaint(k); note('')}}>{layers[k]}</button>)}
                    </div>
                    <p aria-live="polite">{editNote}先选目标图层，再点矢量图中的一条轮廓。门扇和开门弧保持不变。</p>
                  </>}
                  {result.notes.map((note, i) => (
                    <p key={i}>{note}</p>
                  ))}
                </>
              )}
            </section>
            <footer>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              {!result ? (
                <>
                  <p>
                    {import.meta.env.MODE === 'pages' ? '免费识别在浏览器内运行。' : '免费识别由本站处理。'}
                    {aiName && (
                      <>选择 AI 还原时，本站会把选区图像和候选线条发给 {aiName}，可能产生费用。</>
                    )}
                  </p>
                  <div className="tr-actions">
                    <button
                      className={aiName ? 'outline' : 'primary'}
                      disabled={!canRun}
                      onClick={() => run(false)}
                    >
                      免费识别
                    </button>
                    {aiName && (
                      <button className="primary" disabled={!canRun} onClick={() => run(true)}>
                        <Sparkles />
                        AI 还原
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {!scale && <label className="tr-width">选框宽度
                    <input type="number" min={1} step={1} placeholder="进入 3D 前标定" value={realWidth}
                      onChange={e => setRealWidth(e.target.value)} /> mm
                  </label>}
                  <button className="primary tr-enter" onClick={openStudio}><Box />进入 3D 工作台</button>
                  <p>工作台使用全部图层。SVG 仅导出可见图层。</p>
                  <div className="tr-actions">
                    <button className="outline" onClick={() => download('dxf')}>
                      <Download />
                      导出 DXF
                    </button>
                    <button
                      className="outline"
                      onClick={() => download('svg')}
                      disabled={
                        !Object.keys(layers).some((id) => !hidden.includes(id) && result.counts[id])
                      }
                    >
                      SVG
                    </button>
                    <button className="outline" onClick={() => download('json')}>
                      JSON
                    </button>
                  </div>
                </>
              )}
            </footer>
          </aside>
        </div>
      )}
      {!preview && !busy && (
        <div className="tr-status">
          <p role="alert">{error}</p>
          <button className="outline" onClick={() => load(1)}>
            重试
          </button>
        </div>
      )}
      {busy && (
        <div className="tr-status" role="status">
          <LoaderCircle />
          {busy}…
          {preview && (
            <button
              onClick={() => {
                job.current?.abort()
                wait('')
              }}
            >
              取消
            </button>
          )}
        </div>
      )}
    </dialog>
  )
}
