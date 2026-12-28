import { useEffect, useState, useRef, useMemo, useContext } from 'react'
import {
  Download,
  FileDown,
  History,
  FolderOpen,
  LayoutGrid,
  Settings2,
  Check,
  Undo2,
  Redo2,
  ArrowUp,
  Sparkles,
  ChevronDown,
  PencilLine,
  Square,
  FileJson,
  PlusSquare,
  Box,
  Columns2,
  DraftingCompass,
  Link2,
  FileUp,
  KeyRound,
} from 'lucide-react'
import { api, storeProject, saveFile, layoutName, sample, example, errorText } from './core'
import type {
  Plan,
  Project,
  Mode,
  Model,
  Message,
  Layout,
  ViewMode,
  Result,
  Drawing,
  Command,
  FitMove,
  FitDrag,
} from './core'
import Canvas, { diff } from './Canvas'
import ModelPanel from './ModelPanel'
import { Access, Brand, ModeChoice, Dialog } from './shared'
import { Params, Inspector, Review, FurnitureInspector } from './Controls'
import './studio.css'

type Props = {
  initialDrawing?: Drawing
  project: Project
  prompt?: string
  layout?: Layout
  model: Model
  mode: Mode
  setMode: (mode: Mode) => void
  home: () => void
  openFiles: () => void
  start: (layout?: Layout, prompt?: string, name?: string) => void
}
type Changes = { plan: Plan; drawing: Drawing; command: Command; message: string }
type Display = 'plan' | 'model' | 'both'
export default function Studio({
  initialDrawing,
  project,
  layout,
  prompt,
  model,
  mode,
  setMode,
  home,
  openFiles,
  start,
}: Props) {
  const { access, configure, reference } = useContext(Access)
  const [p, update] = useState(project)
  const [drawing, draw] = useState<Drawing | undefined>(initialDrawing)
  const [draft, propose] = useState<Changes>()
  const [view, switchView] = useState<ViewMode>('current')
  const [selected, select] = useState<string>()
  const [drag, setDrag] = useState<FitMove>()
  const [display, setDisplay] = useState<Display>(() => (layout || project.at >= 0 ? 'both' : 'model'))
  const [hidden, setHidden] = useState<string[]>([])
  const [menu, show] = useState('')
  const [status, setStatus] = useState('')
  const [error, notify] = useState('')
  const [text, type] = useState('')
  const [name, rename] = useState(p.name)
  const [exporting, download] = useState(false)
  const [storageError, warn] = useState(false)
  const request = useRef<AbortController | null>(null)
  const messages = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const plan = p.versions[p.at]?.plan
  const active = draft && view !== 'original' ? draft.plan : plan
  const sheet = draft && view !== 'original' ? draft.drawing : drawing
  // Share a transient drag pose across views. Only pointer-up sends a command.
  const scene = useMemo(() => {
    if (!sheet || !drag || draft) return sheet?.scene
    return {
      ...sheet.scene,
      furniture: sheet.scene.furniture.map(item => item.id === drag.id
        ? { ...item, x: item.x + drag.dx, z: item.z + drag.dz } : item),
    }
  }, [sheet, drag, draft])
  const compare = useMemo(
    () => (draft && drawing && draft.command.op !== 'create' ? diff(drawing, draft.drawing) : undefined),
    [draft, drawing],
  )
  const door = plan?.doors.find((d) => d.id === selected)
  const room = plan?.rooms.find((r) => r.id === selected)
  const piece = selected && plan?.furniture?.find((f) => f.id === selected)
  const busy = !!status
  const toggleLayer = (k: string) => {
    if (k === 'furniture' && piece && !draft) select(undefined)
    setHidden((h) => (h.includes(k) ? h.filter((v) => v !== k) : [...h, k]))
  }
  const dragFurniture: FitDrag = (id, x, z, phase) => {
    if (phase === 'cancel') {
      setDrag(undefined)
      return
    }
    if (request.current || draft || hidden.includes('furniture')) return
    const dx = Math.round(x / 10) * 10
    const dz = Math.round(z / 10) * 10
    select(id)
    if (!dx && !dz) return setDrag(undefined)
    setDrag({ id, dx, dz })
    if (phase === 'end') {
      void run({ op: 'move_furniture', target: id, dx, dz }).finally(() => setDrag(undefined))
    }
  }
  function append(...msgs: Message[]) {
    update((old) => ({ ...old, messages: [...old.messages, ...msgs].slice(-60) }))
  }
  function apply(change: Changes, first = false) {
    update((old) => {
      const versions = old.versions.slice(0, old.at + 1)
      versions.push({ plan: change.plan, title: change.message, time: Date.now() })
      return {
        ...old,
        name: old.name === '未命名户型' ? layoutName(change.plan) + ' 方案' : old.name,
        versions,
        at: versions.length - 1,
        messages: first
          ? old.messages
          : [
              ...old.messages,
              {
                role: 'assistant' as const,
                content: '已应用到 R' + (versions.length - 1) + '，可以继续修改。',
              },
            ],
      }
    })
    draw(change.drawing)
    propose(undefined)
    switchView('current')
    if (change.command.op === 'create') select(undefined)
    notify('')
  }
  const discard = () => {
    propose(undefined)
    switchView('current')
    append({ role: 'assistant', content: '已放弃这次修改，保留原图。' })
  }
  async function run(action: Command | string) {
    if (request.current || draft) return
    const isChat = typeof action === 'string'
    const ask = isChat ? action.trim() : ''
    if (isChat && !ask) return
    const controller = new AbortController()
    request.current = controller
    notify('')
    if (isChat) {
      type('')
      append({ role: 'user', content: ask })
    }
    setStatus(
      isChat && mode === 'ai'
        ? (access?.provider === 'linoroute' ? 'LinoRouteAPI' : 'DeepSeek') + ' 正在理解需求…'
        : '正在计算图纸…',
    )
    try {
      const result: Result = await api(
        isChat ? 'chat' : 'plan',
        isChat
          ? {
              plan,
              message: ask,
              mode,
              selected,
              history: p.messages.slice(-8).map(({ role, content }) => ({ role, content })),
            }
          : { plan, command: action },
        controller.signal,
        isChat && mode === 'ai' ? access : undefined,
      )
      const source = result.source
        ? (result.source === 'deepseek-flash' ? 'DeepSeek Flash' : result.source) +
          (result.adjusted ? ' · 参数复核' : '')
        : undefined
      append({ role: 'assistant', content: result.message, source })
      if (result.command?.op === 'annotate')
        setHidden((h) => h.filter((x) => x !== 'dim' && x !== 'text'))
      if (result.drawing && result.plan && result.command) {
        const change = {
          plan: result.plan,
          drawing: result.drawing,
          command: result.command,
          message: result.message,
        }
        const furnishing = change.command.op === 'move_furniture' || change.command.op === 'rotate_furniture'
        setHidden((h) => h.filter((k) => !['dim', 'door', 'wall', 'text'].includes(k) && !(furnishing && k === 'furniture')))
        if (!plan) apply(change, true)
        else {
          propose(change)
          switchView(change.command.op === 'create' ? 'current' : 'overlay')
          if (change.command.op !== 'create' && display === 'model') setDisplay('both')
          if ('target' in change.command) select(change.command.target)
          else select(undefined)
        }
      }
    } catch (e) {
      if (controller.signal.aborted) {
        append({ role: 'assistant', content: '已停止，原图保持不变。' })
        return
      }
      const msg = errorText(e)
      append({ role: 'assistant', content: msg })
      if (isChat) type((t) => t || ask)
    } finally {
      setStatus('')
      request.current = null
    }
  }
  async function gotoVersion(index: number) {
    if (index < 0 || index >= p.versions.length || request.current || draft) return
    const controller = new AbortController()
    request.current = controller
    show('')
    setStatus('正在打开图纸…')
    notify('')
    try {
      const res = await api('render', { plan: p.versions[index].plan }, controller.signal)
      draw(res.drawing)
      // Older trace projects do not yet contain the individual furniture list.
      update((old) => ({
        ...old, at: index,
        versions: old.versions.map((v, i) => i === index && res.plan ? { ...v, plan: res.plan } : v),
      }))
      select(undefined)
    } catch (e) {
      if (!controller.signal.aborted) notify(errorText(e))
    } finally {
      request.current = null
      setStatus('')
    }
  }
  useEffect(() => {
    if (prompt) run(prompt)
    else if (layout) run({ op: 'create', ...layout })
    else if (project.at >= 0 && !initialDrawing) gotoVersion(project.at)
    return () => request.current?.abort()
  }, [])
  useEffect(() => {
    if (p.at >= 0)
      try {
        storeProject(p)
        warn(false)
      } catch {
        warn(true)
      }
  }, [p])
  useEffect(() => {
    if (messages.current) messages.current.scrollTop = messages.current.scrollHeight
  }, [p.messages, busy, draft, selected])
  useEffect(() => {
    const click = (e: PointerEvent) => {
      if (menu === 'export' && !menuRef.current?.contains(e.target as Node)) show('')
    }
    const keys = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches('textarea,input,select') || menu) return
      if (e.key === 'Escape' && !draft) select(undefined)
      if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        gotoVersion(p.at + (e.shiftKey ? 1 : -1))
      }
      if (draft && ['1', '2', '3'].includes(e.key))
        switchView(e.key === '1' ? 'original' : e.key === '2' && compare ? 'overlay' : 'current')
    }
    document.addEventListener('pointerdown', click)
    document.addEventListener('keydown', keys)
    return () => {
      document.removeEventListener('pointerdown', click)
      document.removeEventListener('keydown', keys)
    }
  })
  async function exportFile(kind: 'dxf' | 'json') {
    if (!plan || draft) return
    show('')
    notify('')
    download(true)
    const filename =
      'LinoCAD-' + p.name.replace(/[^a-z0-9\u4e00-\u9fff _-]/gi, '_') + '-R' + p.at + '.' + kind
    try {
      const file =
        kind === 'dxf'
          ? await api<Blob>('export', { plan })
          : new Blob(
              [
                JSON.stringify(
                  {
                    format: 'lino-1',
                    plan,
                    revision: p.at,
                    changes: p.versions.slice(0, p.at + 1).map(({ title, time }) => ({ title, time })),
                  },
                  null,
                  2,
                ),
              ],
              { type: 'application/json' },
            )
      saveFile(filename, file)
    } catch (e) {
      notify(errorText(e))
    } finally {
      download(false)
    }
  }
  const traced = plan?.kind === 'trace'
  const editableDoor = door || plan?.doors.find(d => Math.max(d.left,d.right) >= 250) || plan?.doors[0]
  const exampleMove = editableDoor && (() => {
    const d = editableDoor, dist = Math.min(300,Math.max(d.left,d.right))
    const dir = d.axis === 'y' ? ['上','下'] : ['左','右']
    return dist >= 50 ? d.id + ' 向' + dir[Number(d.left < d.right)] + '移 ' + Math.floor(dist/50)*50 + ' 毫米'
      : d.id + ' 门洞宽度是多少？'
  })()
  const exampleWidth = editableDoor && Math.min(editableDoor.maxWidth, editableDoor.width > 760 ? 750 : 800)
  const suggestions = traced
    ? [
        ...(exampleMove ? [exampleMove] : []),
        ...(plan?.furniture?.some(f => f.kind === 'sofa') ? ['沙发旋转 180 度']
          : editableDoor && exampleWidth && exampleWidth !== editableDoor.width
          ? [editableDoor.id + ' 门宽改为 ' + exampleWidth + ' 毫米']
          : []),
        '显示全部标注',
      ]
    : plan
    ? [
        (door?.name || plan.doors.find((d) => d.name === '书房门')?.name || plan.doors[1].name) +
          '向右移 200 毫米',
        '各房间的面积是多少？',
        '显示全部标注',
      ]
    : [example, '画一套 110 平米的三室一厅两卫']
  function quick(s: string) {
    type(s)
    input.current?.focus()
  }
  const pick = (id?: string) => {
    if (!draft && !busy) select(id)
  }
  const controls = busy || !!draft
  const close = () => show('')
  return (
    <div className="studio">
      <header className="studio-header">
        <div className="left">
          <Brand onClick={home} />
          <button className="tool file-list" title="我的图纸" onClick={openFiles}>
            <FolderOpen />
          </button>
          <button
            className="project-name"
            onClick={() => {
              rename(p.name)
              show('rename')
            }}
            title="重命名图纸"
          >
            <span>{p.name}</span>
            <PencilLine />
          </button>
          {plan && (
            <button className="rev" onClick={() => show('history')}>
              R{p.at}
            </button>
          )}
        </div>
        <div className="right">
          <button className="tool api-tool" title="API 设置" aria-label="API 设置" onClick={configure}>
            <KeyRound />
            <span>API</span>
          </button>
          <button
            className="tool"
            title="新建图纸"
            onClick={() => start(undefined, undefined, '未命名户型')}
          >
            <PlusSquare />
          </button>
          <button
            className="tool"
            title="撤销"
            disabled={controls || p.at < 1}
            onClick={() => gotoVersion(p.at - 1)}
          >
            <Undo2 />
          </button>
          <button
            className="tool"
            title="重做"
            disabled={controls || p.at >= p.versions.length - 1}
            onClick={() => gotoVersion(p.at + 1)}
          >
            <Redo2 />
          </button>
          <button
            className="tool history"
            title="版本历史"
            disabled={!plan || controls}
            onClick={() => show('history')}
          >
            <History />
          </button>
          <div className="export" ref={menuRef}>
            <button
              className="primary"
              disabled={!plan || !drawing || busy || exporting || !!draft}
              onClick={() => show(menu === 'export' ? '' : 'export')}
              aria-expanded={menu === 'export'}
            >
              <Download />
              <span>{exporting ? '正在导出' : '导出'}</span>
              <ChevronDown />
            </button>
            {menu === 'export' && (
              <div className="floating-menu export-menu">
                <button onClick={() => exportFile('dxf')}>
                  <FileDown />
                  导出 CAD 图纸 · DXF
                </button>
                <button onClick={() => exportFile('json')}>
                  <FileJson />
                  下载工程 · JSON
                </button>
                <small>{traced ? '工程 JSON 保存家具位置和朝向。DXF 仅含原图线稿与门洞标注。' : '导出包含全部图层与尺寸标注。'}</small>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className={'workspace' + (draft ? ' reviewing' : '')}>
        {drawing && sheet && scene && plan && active ? (
          <div className={'scene-space display-' + display}>
            <div className="space-bar">
              <div className="view-picker" role="group" aria-label="显示模式">
                {(['plan', 'model', 'both'] as const).map((mode, i) => (
                  <button key={mode} aria-pressed={display === mode} onClick={() => setDisplay(mode)}>
                    {[<DraftingCompass />, <Box />, <Columns2 />][i]}
                    {['2D 平面', '3D 模型', '双视图'][i]}
                  </button>
                ))}
              </div>
              {draft ? (
                <div className="views" role="group" aria-label="核对修改">
                  {(['original', 'overlay', 'current'] as const).map((k, i) => (
                    <button
                      key={k}
                      disabled={k === 'overlay' && !compare}
                      className={view === k ? 'chosen' : ''}
                      aria-pressed={view === k}
                      onClick={() => switchView(k)}
                    >
                      {['原图', '叠图', '改后'][i]}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="view-status">
                  <Link2 />
                  {display === 'both' ? '二维与三维同步' : '2D / 3D 联动'}
                </span>
              )}
            </div>
            <div className="scene-panes">
              <Canvas
                plan={active}
                drawing={draft?.drawing || drawing}
                original={draft ? drawing : undefined}
                comparison={compare}
                move={drag}
                onFurnitureDrag={dragFurniture}
                {...{ selected, view, hidden, toggleLayer }}
                select={pick}
                canEdit={!draft && !busy}
              />
              <ModelPanel
                plan={active}
                data={scene}
                draggingFurniture={!!drag}
                onFurnitureDrag={dragFurniture}
                toggleLayer={toggleLayer}
                selected={selected}
                overlay={view === 'overlay' && compare ? plan : undefined}
                select={pick}
                hidden={hidden}
                editable={!controls}
                toPlan={() => setDisplay('plan')}
              />
            </div>
          </div>
        ) : (
          <section className="board blank">
            <div className="welcome">
              <div className={'mini-print ' + (busy ? 'sketching' : '')}>
                <svg viewBox="0 0 280 170" fill="none" stroke="currentColor" strokeWidth={3.4}>
                  <path d="M25 30H245V149H25Z M116 30V92H99 M69 92H25 M170 30V92H157 M128 92H116 M170 92H200 M230 92H245" />
                  <path
                    strokeWidth="1.35"
                    d="M69 92V62A30 30 0 0 1 99 92M128 92V63A29 29 0 0 1 157 92M230 92V62A30 30 0 0 0 200 92 M25 22V5 M245 22V5 M16 14H254 M19 20L31 8 M239 20L251 8 M254 30H271 M254 149H271 M263 21V158M257 36L269 24M257 155L269 143"
                  />
                </svg>
              </div>
              <h2>{busy ? '正在绘制你的户型…' : '从一张新图开始'}</h2>
              <p>{busy ? '正在准备平面标注和三维模型。' : '描述你想要的房间和尺寸，或从示例开始。'}</p>
              {!busy && (
                <div className="buttons">
                  <button className="primary" onClick={() => show('params')}>
                    <Settings2 />
                    按尺寸绘制
                  </button>
                  <button className="outline" onClick={() => run({ op: 'create', ...sample })}>
                    <LayoutGrid />
                    使用示例
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
        <aside className="chat">
          <div className="chat-head">
            <h3>
              <Sparkles />
              制图助手
            </h3>
            <div className="drawing-buttons">
              <button title="参考图起稿" onClick={reference} disabled={controls}>
                <FileUp />
                参考图
              </button>
              {!traced && <button title="按尺寸绘制" disabled={controls} onClick={() => show('params')}>
                <Settings2 />
                参数绘图
              </button>}
            </div>
          </div>
          <div className="conversation" ref={messages}>
            {!p.messages.length && (
              <div className="bubble assistant">
                <p>告诉我户型总宽、进深和房间需求。也可以提供面积，我会估算宽深，供你确认。</p>
              </div>
            )}
            {p.messages.map((m, i) => (
              <div key={i} className={'bubble ' + m.role}>
                {m.source && (
                  <small>
                    <Sparkles />
                    {m.source}
                  </small>
                )}
                <p>{m.content}</p>
              </div>
            ))}
            {busy && (
              <div className="thinking">
                <i />
                {status}
              </div>
            )}
          </div>
          {error && <p className="error">{error}</p>}
          {draft && plan ? (
            <Review
              before={plan}
              next={draft.plan}
              furnishing={traced && drawing ? [drawing.scene.furniture, draft.drawing.scene.furniture] : undefined}
              count={compare?.count}
              cmd={draft.command}
              accept={() => apply(draft)}
              discard={discard}
            />
          ) : (
            <>
              {piece ? (
                <FurnitureInspector item={piece} move={drag} busy={busy} clear={() => select(undefined)} edit={run} />
              ) : door || room ? (
                <Inspector
                  key={String(p.at) + selected}
                  room={room}
                  door={door}
                  select={pick}
                  busy={busy}
                  edit={run}
                />
              ) : (
                <div className="suggestions">
                  {suggestions.map((s) => (
                    <button key={s} disabled={busy} onClick={() => quick(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
              <div className="composer">
                <textarea
                  aria-label="输入改图要求"
                  value={text}
                  ref={input}
                  onChange={(e) => type(e.target.value)}
                  maxLength={600}
                  rows={3}
                  placeholder={piece ? '例如，把它向右移 200 毫米' : traced ? '例如，沙发换个方向，或点选家具再说要求…' : plan ? '例如，把书房门向右移 300 毫米…' : '描述想画的户型…'}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      run(text)
                    }
                  }}
                />
                <div className="prompt-foot">
                  <ModeChoice {...{ model, mode, setMode }} />
                  {busy ? (
                    <button className="send" onClick={() => request.current?.abort()} title="停止">
                      <Square />
                    </button>
                  ) : (
                    <button
                      className="send"
                      aria-label="发送"
                      disabled={!text.trim()}
                      onClick={() => run(text)}
                    >
                      <ArrowUp />
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
          <div className="chat-note">方案参考 · 施工前请由专业人员复核</div>
        </aside>
      </main>
      <footer className="studio-foot">
        <span>
          {active?.kind === 'trace'
            ? '原图还原　·　选区 ' + active.width + ' × ' + active.depth + ' mm　·　' + active.doors.length + ' 扇平开门'
            : active
            ? layoutName(active) +
              '　·　' +
              active.width +
              ' × ' +
              active.depth +
              ' mm　·　外轮廓 ' +
              ((active.width * active.depth) / 1e6).toFixed(2) +
              ' m²'
            : '绘图单位　mm'}
        </span>
        <span>
          {storageError
            ? '浏览器存储不足，请下载工程'
            : draft
              ? '修改待确认'
              : plan
                ? '已保存到本机浏览器'
                : '新建图纸'}
        </span>
      </footer>
      {menu === 'params' && <Params close={close} submit={run} />}
      {menu === 'rename' && (
        <Dialog title="重命名图纸" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) {
                update({ ...p, name: name.trim() })
                close()
              }
            }}
          >
            <input
              className="name-field"
              maxLength={32}
              required
              autoFocus
              aria-label="图纸名称"
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <div className="buttons">
              <button className="primary">保存名称</button>
            </div>
          </form>
        </Dialog>
      )}
      {menu === 'history' && (
        <Dialog title="版本历史" close={close}>
          <p className="muted">选择版本回看。在旧版本应用新修改会替换后续版本。</p>
          <div className="project-list">
            {p.versions
              .map((v, i) => (
                <button key={i} disabled={controls} onClick={() => gotoVersion(i)}>
                  <b>R{i}</b>
                  <div>
                    {v.title}
                    <small>{new Date(v.time).toLocaleString()}</small>
                  </div>
                  {i === p.at && <Check />}
                </button>
              ))
              .reverse()}
          </div>
        </Dialog>
      )}
    </div>
  )
}
