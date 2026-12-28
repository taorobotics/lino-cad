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
import { t } from './i18n'
import { traceMessage } from './traceLabels'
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
  drawing: { width: number; height: number; mmPerPixel: number; paths: Record<string, number[][][]> }
}
type Tool = 'crop' | 'measure' | 'pan'
const layerNames = { wall: '墙体', window: '窗线', door: '门与开启线', detail: '细部线条' }
type TraceLayer = 'wall' | 'window' | 'detail'
// Each non-door path has exactly one matching CAD polygon, including holes.
// Move both representations together. Edits never need another API call.
function reassign(r: Result, pos: Point, layer: TraceLayer, hidden: string[]) {
  const doc = new DOMParser().parseFromString(r.svg, 'image/svg+xml')
  const ctx = document.createElement('canvas').getContext('2d')!
  const x = pos.x * r.drawing.width,
    y = pos.y * r.drawing.height
  const groups = Array.from(doc.querySelectorAll<SVGGElement>('[data-layer]')).reverse()
  const dest = groups.find((g) => g.dataset.layer === layer)!
  for (const tolerance of [1, 7]) {
    ctx.lineWidth = tolerance
    for (const group of groups) {
      const source = group.dataset.layer!
      if (source === 'door' || hidden.includes(source)) continue
      for (const [i, path] of Array.from(group.children).entries()) {
        const shape = new Path2D(path.getAttribute('d')!)
        if (!ctx.isPointInPath(shape, x, y, 'evenodd') && !ctx.isPointInStroke(shape, x, y)) continue
        if (source === layer) return r
        const paths = { ...r.drawing.paths }
        paths[layer] = [...paths[layer], paths[source][i]]
        paths[source] = paths[source].filter((_, j) => j !== i)
        dest.appendChild(path)
        const counts = { ...r.counts, [source]: paths[source].length, [layer]: paths[layer].length }
        return {
          ...r,
          drawing: { ...r.drawing, paths },
          counts,
          svg: new XMLSerializer().serializeToString(doc.documentElement),
        }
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
      <button
        title={t('上一页', '上一頁', 'Previous page', '前のページ')}
        onClick={() => open(page - 1)}
        disabled={page === 1}
      >
        <ChevronLeft />
      </button>
      <input
        type="text"
        aria-label={t('PDF 页码', 'PDF 頁碼', 'PDF page number', 'PDF のページ番号')}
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
      <button
        title={t('下一页', '下一頁', 'Next page', '次のページ')}
        onClick={() => open(page + 1)}
        disabled={page === pages}
      >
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
  const label = overlay
    ? t('叠图比对', '疊圖比對', 'Overlay', '重ね合わせ')
    : index
      ? t('矢量图', '向量圖', 'Vector plan', 'ベクター図')
      : t('原图', '原圖', 'Original', '原図')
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
      aria-label={
        pan
          ? t(
              `方向键平移${label}`,
              `方向鍵平移${label}`,
              `${label}. Use the arrow keys to pan.`,
              `${label}。矢印キーで移動`,
            )
          : t(
              '户型选区，方向键微调位置',
              '平面圖選區，使用方向鍵微調位置',
              'Use the arrow keys to adjust the selection',
              '矢印キーで間取りの選択範囲を微調整',
            )
      }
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
            alt={t('原图', '原圖', 'Original', '原図')}
            src={result?.image || preview.image}
            style={{ opacity: overlay ? opacity / 100 : 1 }}
          />
        )}
        {hasVector && vector && (
          <img
            alt={t('识别后的矢量图', '辨識後的向量圖', 'Traced vector plan', 'トレースしたベクター図')}
            src={vector}
          />
        )}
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
                  <i data-handle="move" title={t('移动选区', '移動選區', 'Move selection', '選択範囲を移動')}>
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

export default function Trace({ file, close, aiName }: { file: File; close: () => void; aiName?: string }) {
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
    keep([...undo.slice(-14), result])
    hide(hidden.filter((k) => k !== paint))
    finish(next)
    note('已移入' + layerNames[paint] + '。')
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
    request('正在按原图构建墙体和门窗', async (signal) => {
      const raw = { ...result.drawing, mmPerPixel: scale || +realWidth / result.drawing.width }
      const response = await api('trace/studio', raw, signal)
      if (!signal.aborted) openResult(response, fileName + t(' · 原图', ' · 原圖', ' · Traced', ' · 原図'))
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
    else saveFile(name, new Blob([JSON.stringify(result.drawing, null, 2)], { type: 'application/json' }))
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
    ? paint
      ? t(
          '点击矢量线条修正分层',
          '點選向量線條修正分層',
          'Select a vector line to change its layer',
          'ベクター線を選んでレイヤーを変更',
        )
      : t(
          '拖动平移 · 同步缩放',
          '拖曳平移 · 同步縮放',
          'Drag to pan · Linked zoom',
          'ドラッグで移動・ズーム連動',
        )
    : tool === 'measure'
      ? [
          t(
            '点击水平尺寸线两端',
            '點選水平尺寸線的兩端',
            'Pick both ends of a horizontal dimension',
            '水平寸法線の両端を選択',
          ),
          t('请点选另一端', '請點選另一端', 'Pick the other end', 'もう一方の端を選択'),
          mm
            ? t(
                '再次点击可重新取点',
                '再次點選可重新取點',
                'Tap to select again',
                'もう一度タップして選び直す',
              )
            : t(
                '请填写两点实际距离',
                '請填入兩點的實際距離',
                'Enter the actual distance',
                '実際の距離を入力',
              ),
        ][marks.length]
      : tool === 'pan'
        ? t('拖动平移图纸', '拖曳平移圖面', 'Drag to pan', 'ドラッグで図面を移動')
        : t(
            '拖动框选 · 拉动边角微调',
            '拖曳框選 · 拉動邊角微調',
            'Drag to select · Resize at the edges',
            'ドラッグで選択・枠の端で調整',
          )
  const selection = { box, marks, setBox, setMarks }
  const closeLabel = t('关闭原图还原', '關閉原圖還原', 'Close tracing', 'トレースを閉じる')
  return (
    <dialog ref={dialog} className="trace" aria-labelledby="tr-title" onCancel={close}>
      <header className="tr-head">
        <ScanLine />
        <h2 id="tr-title">{t('原图还原', '原圖還原', 'Trace a plan', '図面トレース')}</h2>
        <span title={file.name}>{file.name}</span>
        <div className="tr-steps">
          <button className={!result ? 'active' : ''} onClick={back} disabled={!!busy || !result}>
            <b>1</b>
            {t('选取范围', '選取範圍', 'Select area', '範囲を指定')}
          </button>
          <ChevronRight />
          <span className={result ? 'active' : ''}>
            <b>2</b>
            {t('核对结果', '核對結果', 'Review', '結果を確認')}
          </span>
        </div>
        <button title={closeLabel} aria-label={closeLabel} onClick={close}>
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
                      title={t('框选户型', '框選平面圖', 'Select a floor plan', '間取りを範囲選択')}
                      aria-pressed={tool === 'crop'}
                      onClick={() => choose('crop')}
                    >
                      <Crop />
                      {t('框选', '框選', 'Select', '範囲')}
                    </button>
                    <button
                      title={t('平移图纸', '平移圖面', 'Pan drawing', '図面を移動')}
                      aria-pressed={tool === 'pan'}
                      onClick={() => choose('pan')}
                    >
                      <Hand />
                    </button>
                    <button
                      title={t(
                        '水平两点校准',
                        '水平兩點校正',
                        'Set scale using two horizontal points',
                        '水平な 2 点で縮尺を設定',
                      )}
                      aria-pressed={tool === 'measure'}
                      onClick={() => choose('measure')}
                    >
                      <Ruler />
                      {t('校准', '校正', 'Scale', '縮尺')}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="tr-group">
                    <button aria-pressed={!overlay} onClick={() => stack(false)}>
                      <Columns2 />
                      {t('并排', '並排', 'Split', '並べる')}
                    </button>
                    <button aria-pressed={overlay} onClick={() => stack(true)}>
                      <Layers2 />
                      {t('叠图', '疊圖', 'Overlay', '重ねる')}
                    </button>
                  </div>
                  {overlay && (
                    <label className="tr-opacity">
                      {t('原图', '原圖', 'Original', '原図')}
                      <input
                        aria-label={t(
                          '原图不透明度',
                          '原圖不透明度',
                          'Original image opacity',
                          '原図の不透明度',
                        )}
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
                <button
                  title={t('缩小', '縮小', 'Zoom out', '縮小')}
                  disabled={camera.zoom <= 1}
                  onClick={() => zoom(1 / 1.4)}
                >
                  <Minus />
                </button>
                <button title={t('复位', '重設', 'Reset view', '表示をリセット')} onClick={() => view(fit)}>
                  {Math.round(camera.zoom * 100)}%
                </button>
                <button
                  title={t('放大', '放大', 'Zoom in', '拡大')}
                  disabled={camera.zoom >= 12}
                  onClick={() => zoom(1.4)}
                >
                  <Plus />
                </button>
                <button
                  title={t('适应画布', '符合畫布', 'Fit to view', '全体を表示')}
                  onClick={() => view(fit)}
                >
                  <Scan />
                </button>
                {!result && (
                  <button
                    title={t('放大选区', '放大選區', 'Zoom to selection', '選択範囲を拡大')}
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
                  <h3>{t('识别范围', '辨識範圍', 'Area to trace', 'トレース範囲')}</h3>
                  <p>
                    {t(
                      '选中完整户型，避开标题、表格和图例。',
                      '選取完整平面圖，避開標題、表格與圖例。',
                      'Include the entire floor plan. Leave out titles, tables and legends.',
                      '間取り全体を選び、表題・表・凡例を除いてください。',
                    )}
                  </p>
                  <div className="tr-choice">
                    <button
                      onClick={() => {
                        setBox(preview.box || full)
                        choose('crop')
                        view(fit)
                      }}
                    >
                      <ScanLine />
                      {t('推荐选区', '建議選區', 'Suggested', '推奨範囲')}
                    </button>
                    <button
                      onClick={() => {
                        setBox(full)
                        choose('crop')
                        view(fit)
                      }}
                    >
                      {t('整页', '整頁', 'Full page', 'ページ全体')}
                    </button>
                  </div>
                  <hr />
                  <h3>
                    {t('尺寸校准', '尺寸校正', 'Set scale', '縮尺の設定')}{' '}
                    <small>{t('选填', '選填', 'Optional', '任意')}</small>
                  </h3>
                  <label className="tr-field">
                    {marks.length
                      ? t(
                          '两点间的水平距离',
                          '兩點間的水平距離',
                          'Horizontal distance between points',
                          '2 点間の水平距離',
                        )
                      : t(
                          '选框实际宽度',
                          '選框實際寬度',
                          'Actual width of the selection',
                          '選択範囲の実際の幅',
                        )}
                    <div>
                      <input
                        type="number"
                        min={1}
                        max={1_000_000}
                        step={1}
                        inputMode="numeric"
                        value={mm}
                        placeholder={t('未校准', '未校正', 'Scale not set', '未設定')}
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
                      {marks.length
                        ? t('重新取点', '重新取點', 'Pick again', '選び直す')
                        : t('在图上选两点', '在圖上選兩點', 'Pick two points', '図面で 2 点を選択')}
                    </button>
                    {(marks.length > 0 || tool === 'measure') && (
                      <button
                        onClick={() => {
                          setMarks([])
                          choose('crop')
                        }}
                      >
                        {t('改用框宽', '改用框寬', 'Use selection width', '枠の幅を使用')}
                      </button>
                    )}
                  </div>
                  <p aria-live="polite">
                    {badWidth
                      ? t(
                          '请填写 1 到 1,000,000 之间的整数毫米。',
                          '請輸入 1 到 1,000,000 之間的整數毫米。',
                          'Enter a whole number from 1 to 1,000,000 mm.',
                          '1 ～ 1,000,000 mm の整数を入力してください。',
                        )
                      : marks.length === 1
                        ? t(
                            '再点一下水平尺寸线的另一端。',
                            '再點選水平尺寸線的另一端。',
                            'Select the other end of the horizontal dimension line.',
                            '水平寸法線のもう一方の端を選んでください。',
                          )
                        : invalid
                          ? t(
                              '两点过近，请重新取点。',
                              '兩點太近，請重新取點。',
                              'These points are too close. Pick two farther apart.',
                              '2 点が近すぎます。離れた 2 点を選び直してください。',
                            )
                          : marks.length === 2
                            ? t(
                                '请填写这段尺寸的实际长度，按水平投影换算。',
                                '請輸入這段尺寸的實際長度，按水平投影換算。',
                                'Enter the actual length. The scale uses the horizontal distance.',
                                '実際の長さを入力してください。水平方向の距離から縮尺を求めます。',
                              )
                            : tool === 'measure'
                              ? t(
                                  '依次点选一条水平尺寸线的两端。',
                                  '依序點選一條水平尺寸線的兩端。',
                                  'Select both ends of a horizontal dimension line in turn.',
                                  '水平寸法線の両端を順に選んでください。',
                                )
                              : t(
                                  '未校准时，DXF 按像素导出。',
                                  '未校正時，DXF 以像素匯出。',
                                  'Without a scale, DXF exports use pixels.',
                                  '縮尺が未設定の場合、DXF はピクセル単位で書き出されます。',
                                )}
                  </p>
                </>
              ) : (
                <>
                  <button className="tr-back" onClick={back}>
                    <ArrowLeft />
                    {t('重新框选', '重新框選', 'Reselect area', '範囲を選び直す')}
                  </button>
                  <h3>
                    {t('识别结果', '辨識結果', 'Trace results', 'トレース結果')}{' '}
                    <small>{result.model || t('免费识别', '免費辨識', 'Free trace', '無料トレース')}</small>
                  </h3>
                  <strong className="tr-size">
                    {metric(result.drawing.width * (scale || 1))} ×{' '}
                    {metric(result.drawing.height * (scale || 1))} {scale ? 'mm' : 'px'}
                  </strong>
                  <p>
                    {!scale
                      ? t(
                          '选区未校准，DXF 按像素导出。',
                          '選區未校正，DXF 以像素匯出。',
                          'No scale was set. The DXF will use pixels.',
                          '縮尺が未設定のため、DXF はピクセル単位で書き出されます。',
                        )
                      : marks.length === 2
                        ? t(
                            `按两点间距 ${metric(+mm)} mm 换算。选区尺寸包含边缘留白。`,
                            `按兩點間距 ${metric(+mm)} mm 換算。選區尺寸包含邊緣留白。`,
                            `Scaled using the ${metric(+mm)} mm distance between points. The selection includes margins.`,
                            `2 点間の距離 ${metric(+mm)} mm から換算しています。選択範囲には余白が含まれます。`,
                          )
                        : t(
                            '按输入的框宽换算选区尺寸。',
                            '依輸入的框寬換算選區尺寸。',
                            'Scaled to the selection width you entered.',
                            '入力した枠の幅から換算しています。',
                          )}
                  </p>
                  <hr />
                  <h3>
                    {t('图层', '圖層', 'Layers', 'レイヤー')}{' '}
                    <small>
                      {t('点击显示或隐藏', '點選顯示或隱藏', 'Toggle visibility', '表示の切り替え')}
                    </small>
                  </h3>
                  <div className="tr-layers">
                    {Object.entries(layerNames).map(([id, title]) => (
                      <button
                        key={id}
                        aria-pressed={!hidden.includes(id)}
                        data-id={id}
                        onClick={() =>
                          hide(hidden.includes(id) ? hidden.filter((k) => k !== id) : [...hidden, id])
                        }
                      >
                        <i />
                        {traceMessage(title)}
                        <span>
                          {result.counts[id] || 0}
                          {id === 'door' ? t(' 扇', ' 扇', '', ' 枚') : t(' 组', ' 組', '', ' 組')}
                        </span>
                        {hidden.includes(id) ? <EyeOff /> : <Eye />}
                      </button>
                    ))}
                  </div>
                  <div className="tr-repair">
                    <button
                      onClick={() => {
                        setPaint(paint ? undefined : 'wall')
                        note('')
                      }}
                    >
                      {paint
                        ? t('完成修正', '完成修正', 'Done', '修正を完了')
                        : t('修正分层', '修正分層', 'Edit layers', 'レイヤーを修正')}
                    </button>
                    {!!undo.length && (
                      <button
                        onClick={() => {
                          finish(undo[undo.length - 1])
                          keep(undo.slice(0, -1))
                          note('已撤销上一次修正。')
                        }}
                      >
                        {t('撤销', '撤銷', 'Undo', '元に戻す')}
                      </button>
                    )}
                  </div>
                  {paint && (
                    <>
                      <div className="tr-group">
                        {(['wall', 'window', 'detail'] as const).map((k) => (
                          <button
                            key={k}
                            aria-pressed={paint === k}
                            onClick={() => {
                              setPaint(k)
                              note('')
                            }}
                          >
                            {traceMessage(layerNames[k])}
                          </button>
                        ))}
                      </div>
                      <p aria-live="polite">
                        {editNote && traceMessage(editNote)}
                        {t(
                          '先选目标图层，再点矢量图中的一条轮廓。门扇和开门弧保持不变。',
                          '先選目標圖層，再點選向量圖中的一條輪廓。門扇與開門弧維持不變。',
                          'Choose a layer, then select an outline in the vector plan. Doors and swing arcs stay unchanged.',
                          '移動先のレイヤーを選び、ベクター図の輪郭を選択してください。ドアと開閉軌跡は変更されません。',
                        )}
                      </p>
                    </>
                  )}
                  {result.notes.map((note, i) => (
                    <p key={i}>{traceMessage(note)}</p>
                  ))}
                </>
              )}
            </section>
            <footer>
              {error && (
                <p className="error" role="alert">
                  {traceMessage(error)}
                </p>
              )}
              {!result ? (
                <>
                  <p>
                    {import.meta.env.MODE === 'pages'
                      ? t(
                          '免费识别在浏览器内运行。',
                          '免費辨識在瀏覽器內執行。',
                          'Free tracing runs in your browser. ',
                          '無料トレースはブラウザ内で実行されます。',
                        )
                      : t(
                          '免费识别由本站处理。',
                          '免費辨識由本站處理。',
                          'Free tracing runs on this site’s server. ',
                          '無料トレースはこのサイトのサーバーで実行されます。',
                        )}
                    {aiName &&
                      t(
                        `选择 AI 还原时，本站会把选区图像和候选线条发给 ${aiName}，可能产生费用。`,
                        `選擇 AI 還原時，會將選區圖片與候選線條傳送給 ${aiName}，可能產生費用。`,
                        `AI tracing sends the selected image and candidate lines to ${aiName}. Charges may apply.`,
                        `AI トレースでは選択範囲の画像と候補の線を ${aiName} に送信します。料金が発生する場合があります。`,
                      )}
                  </p>
                  <div className="tr-actions">
                    <button
                      className={aiName ? 'outline' : 'primary'}
                      disabled={!canRun}
                      onClick={() => run(false)}
                    >
                      {t('免费识别', '免費辨識', 'Free trace', '無料トレース')}
                    </button>
                    {aiName && (
                      <button className="primary" disabled={!canRun} onClick={() => run(true)}>
                        <Sparkles />
                        {t('AI 还原', 'AI 還原', 'AI trace', 'AI トレース')}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {!scale && (
                    <label className="tr-width">
                      {t('选框宽度', '選框寬度', 'Area width', '枠の幅')}
                      <input
                        type="number"
                        min={1}
                        step={1}
                        placeholder={t(
                          '进入 3D 前标定',
                          '進入 3D 前校正',
                          'Set before 3D',
                          '3D 表示前に設定',
                        )}
                        value={realWidth}
                        onChange={(e) => setRealWidth(e.target.value)}
                      />{' '}
                      mm
                    </label>
                  )}
                  <button className="primary tr-enter" onClick={openStudio}>
                    <Box />
                    {t('进入 3D 工作台', '進入 3D 工作區', 'Open 3D studio', '3D ワークスペースを開く')}
                  </button>
                  <p>
                    {t(
                      '工作台使用全部图层。SVG 仅导出可见图层。',
                      '工作區使用全部圖層。SVG 僅匯出可見圖層。',
                      'The studio uses all layers. SVG includes only visible layers.',
                      'ワークスペースでは全レイヤーを使用します。SVG には表示中のレイヤーのみを書き出します。',
                    )}
                  </p>
                  <div className="tr-actions">
                    <button className="outline" onClick={() => download('dxf')}>
                      <Download />
                      {t('导出 DXF', '匯出 DXF', 'Export DXF', 'DXF 書き出し')}
                    </button>
                    <button
                      className="outline"
                      onClick={() => download('svg')}
                      disabled={
                        !Object.keys(layerNames).some((id) => !hidden.includes(id) && result.counts[id])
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
          <p role="alert">{traceMessage(error)}</p>
          <button className="outline" onClick={() => load(1)}>
            {t('重试', '重試', 'Retry', '再試行')}
          </button>
        </div>
      )}
      {busy && (
        <div className="tr-status" role="status">
          <LoaderCircle />
          {traceMessage(busy)}…
          {preview && (
            <button
              onClick={() => {
                job.current?.abort()
                wait('')
              }}
            >
              {t('取消', '取消', 'Cancel', 'キャンセル')}
            </button>
          )}
        </div>
      )}
    </dialog>
  )
}
