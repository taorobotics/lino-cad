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
import { api, storeProject, saveFile, layoutName, sample, errorText, providerName } from './core'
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
import { Access, Brand, ModeChoice, Dialog, GlassMenu } from './shared'
import { Params, Inspector, Review, FurnitureInspector } from './Controls'
import { t, label, layoutTitle, localPrompt, locale, localMessage } from './i18n'
import LanguagePicker from './LanguagePicker'
import { studioSuggestions, studioMessage } from './studioLabels'
import './studio.css'

type Props = {
  initialDrawing?: Drawing
  project: Project
  prompt?: string
  promptIntent?: string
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
  promptIntent,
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
  const [typed, type] = useState('')
  const [intent, setIntent] = useState<string>()
  const [name, rename] = useState(label(p.name))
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
  const suggestions = studioSuggestions(plan, door)
  const choice = suggestions.find((s) => s.intent === intent)
  const text = choice?.text ?? typed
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
        name: old.name === '未命名户型' ? layoutTitle(change.plan.bedrooms, change.plan.bathrooms, change.plan.study, true) : old.name,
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
  async function run(action: Command | string, suggestion?: string) {
    if (request.current || draft) return
    const isChat = typeof action === 'string'
    const ask = isChat ? action.trim() : ''
    if (isChat && !ask) return
    const controller = new AbortController()
    request.current = controller
    notify('')
    if (isChat) {
      type('')
      setIntent(undefined)
      append({ role: 'user', content: ask })
    }
    setStatus(isChat && mode === 'ai'
      ? providerName(access?.provider)
      : 'drawing')
    try {
      const result: Result = await api(
        isChat ? 'chat' : 'plan',
        isChat
          ? {
              plan,
              message: suggestion ?? localPrompt(ask),
              locale: mode === 'ai' && locale() !== 'zh' ? locale() : undefined,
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
      if (isChat) {
        type((value) => value || ask)
        if (suggestion && !input.current?.value) setIntent(suggestion)
      }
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
    setStatus('opening')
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
    if (prompt) run(prompt, promptIntent)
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
      'LinoCAD-' + label(p.name).replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9fff _-]/gi, '_') + '-R' + p.at + '.' + kind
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
  function quick(s: { text: string; intent: string }) {
    setIntent(s.intent)
    type(s.text)
    input.current?.focus()
  }
  const pick = (id?: string) => {
    if (!draft && !busy) select(id)
  }
  const controls = busy || !!draft
  const close = () => show('')
  const placeholder = mode === 'local' && locale() !== 'zh'
    ? piece || door || room
      ? t('', '用上方工具調整，或輸入簡體中文指令…', 'Use the controls above or type in Chinese…', '上のツールで編集するか、中国語で入力…')
      : t('', '選用上方建議，或輸入簡體中文指令…', 'Pick a suggestion or type in Chinese…', '上の候補を選ぶか、中国語で入力…')
    : piece
      ? t('例如，把它向右移 200 毫米', '例如，向右移動 200 毫米', 'Move it 200 mm to the right', '例：右へ 200 mm 移動')
    : traced
      ? t('例如，沙发换个方向，或点选家具再说要求…', '例如，幫沙發轉向，或點選家具再說明需求…', 'Turn the sofa, or select furniture to edit…', '例：ソファの向きを変える。家具を選択して指示もできます…')
    : plan
      ? t('例如，把书房门向右移 300 毫米…', '例如，將書房門向右移 300 毫米…', 'Move the study door 300 mm right…', '例：書斎のドアを右に 300 mm 移動…')
    : t('描述想画的户型…', '描述想畫的格局…', 'Describe your floor plan…', '作りたい間取りを入力…')
  const displayNames = [
    t('2D 平面', '2D 平面', '2D plan', '2D 平面'),
    t('3D 模型', '3D 模型', '3D model', '3D モデル'),
    t('双视图', '雙視圖', 'Split', '分割'),
  ]
  return (
    <div className="studio">
      <header className="studio-header">
        <div className="left">
          <Brand onClick={home} />
          <button className="tool file-list" title={t('我的图纸', '我的圖紙', 'My drawings', 'マイ図面')} onClick={openFiles}>
            <FolderOpen />
          </button>
          <button
            className="project-name"
            onClick={() => {
              rename(label(p.name))
              show('rename')
            }}
            title={t('重命名图纸', '重新命名圖紙', 'Rename drawing', '図面名を変更')}
          >
            <span>{label(p.name)}</span>
            <PencilLine />
          </button>
          {plan && (
            <button className="rev" onClick={() => show('history')}>
              R{p.at}
            </button>
          )}
        </div>
        <div className="right">
          <LanguagePicker compact />
          <button className="tool api-tool" title={t('API 设置', 'API 設定', 'API settings', 'API 設定')} aria-label={t('API 设置', 'API 設定', 'API settings', 'API 設定')} onClick={configure}>
            <KeyRound />
            <span>API</span>
          </button>
          <button
            className="tool new-drawing"
            title={t('新建图纸', '新增圖紙', 'New drawing', '図面を新規作成')}
            onClick={() => start(undefined, undefined, '未命名户型')}
          >
            <PlusSquare />
          </button>
          <button
            className="tool"
            title={t('撤销', '復原', 'Undo', '元に戻す')}
            disabled={controls || p.at < 1}
            onClick={() => gotoVersion(p.at - 1)}
          >
            <Undo2 />
          </button>
          <button
            className="tool"
            title={t('重做', '重做', 'Redo', 'やり直す')}
            disabled={controls || p.at >= p.versions.length - 1}
            onClick={() => gotoVersion(p.at + 1)}
          >
            <Redo2 />
          </button>
          <button
            className="tool history"
            title={t('版本历史', '版本記錄', 'Revision history', 'バージョン履歴')}
            disabled={!plan || controls}
            onClick={() => show('history')}
          >
            <History />
          </button>
          <div className="export" ref={menuRef} onKeyDown={e => {
            if (e.key === 'Escape' && menu === 'export') {
              e.stopPropagation()
              show('')
              menuRef.current?.querySelector('button')?.focus()
            }
          }}>
            <button
              className="primary"
              disabled={!plan || !drawing || busy || exporting || !!draft}
              onClick={() => show(menu === 'export' ? '' : 'export')}
              aria-expanded={menu === 'export'}
              aria-label={t('导出', '匯出', 'Export', '書き出し')}
            >
              <Download />
              <span>{exporting ? t('正在导出', '正在匯出', 'Exporting', '書き出し中') : t('导出', '匯出', 'Export', '書き出し')}</span>
              <ChevronDown />
            </button>
            <GlassMenu open={menu === 'export'} className="floating-menu export-menu">
                <button onClick={() => exportFile('dxf')}>
                  <FileDown />
                  {t('导出 CAD 图纸 · DXF', '匯出 CAD 圖紙 · DXF', 'Export CAD · DXF', 'CAD 図面を書き出す · DXF')}
                </button>
                <button onClick={() => exportFile('json')}>
                  <FileJson />
                  {t('下载工程 · JSON', '下載專案 · JSON', 'Download project · JSON', 'プロジェクトを保存 · JSON')}
                </button>
                <small>{traced ? t('工程 JSON 保存家具位置和朝向。DXF 仅含原图线稿与门洞标注。', '專案 JSON 會儲存家具位置和朝向。DXF 僅含原圖線稿與門洞標註。', 'JSON saves furniture positions and angles. DXF includes only traced lines and door dimensions.', 'JSONには家具の位置と向きを保存します。DXFにはトレースした線と開口寸法のみを含みます。') : t('导出包含全部图层与尺寸标注。', '匯出包含所有圖層與尺寸標註。', 'Includes all layers and dimensions.', 'すべてのレイヤーと寸法を含みます。')}</small>
            </GlassMenu>
          </div>
        </div>
      </header>
      <main className={'workspace' + (draft ? ' reviewing' : '')}>
        {drawing && sheet && scene && plan && active ? (
          <div className={'scene-space display-' + display}>
            <div className="space-bar">
              <div className="view-picker" role="group" aria-label={t('显示模式', '顯示模式', 'Display mode', '表示モード')}>
                {(['plan', 'model', 'both'] as const).map((mode, i) => (
                  <button key={mode} aria-label={displayNames[i]} aria-pressed={display === mode} onClick={() => setDisplay(mode)}>
                    {[<DraftingCompass />, <Box />, <Columns2 />][i]}
                    <span>{displayNames[i]}</span>
                    <span className="short-mode">{['2D', '3D', displayNames[2]][i]}</span>
                  </button>
                ))}
              </div>
              {draft ? (
                <div className="views" role="group" aria-label={t('核对修改', '檢查修改', 'Compare changes', '変更を比較')}>
                  {(['original', 'overlay', 'current'] as const).map((k, i) => (
                    <button
                      key={k}
                      disabled={k === 'overlay' && !compare}
                      className={view === k ? 'chosen' : ''}
                      aria-pressed={view === k}
                      onClick={() => switchView(k)}
                    >
                      {[
                        t('原图', '原圖', 'Before', '元図'),
                        t('叠图', '疊圖', 'Overlay', '重ねる'),
                        t('改后', '修改後', 'After', '変更後'),
                      ][i]}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="view-status">
                  <Link2 />
                  {display === 'both' ? t('二维与三维同步', '平面與立體同步', '2D and 3D in sync', '2D・3D 同期中') : t('2D / 3D 联动', '2D / 3D 連動', '2D / 3D linked', '2D / 3D 連動')}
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
              <h2>{busy ? t('正在绘制你的户型…', '正在繪製你的格局…', 'Drawing your floor plan…', '間取り図を作成中…') : t('从一张新图开始', '從新圖開始', 'Start a new drawing', '新しい図面を作成')}</h2>
              <p>{busy ? t('正在准备平面标注和三维模型。', '正在準備平面標註和立體模型。', 'Preparing dimensions and the 3D model.', '寸法と3Dモデルを準備しています。') : t('描述你想要的房间和尺寸，或从示例开始。', '描述需要的房間和尺寸，或從範例開始。', 'Describe the rooms and dimensions, or try a sample.', '部屋数と寸法を指定するか、サンプルをお試しください。')}</p>
              {!busy && (
                <div className="buttons">
                  <button className="primary" onClick={() => show('params')}>
                    <Settings2 />
                    {t('按尺寸绘制', '依尺寸繪製', 'Draw to size', '寸法を指定')}
                  </button>
                  <button className="outline" onClick={() => run({ op: 'create', ...sample })}>
                    <LayoutGrid />
                    {t('使用示例', '使用範例', 'Use sample', 'サンプル')}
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
              {t('制图助手', '製圖助手', 'Assistant', '作図支援')}
            </h3>
            <div className="drawing-buttons">
              <button title={t('参考图起稿', '從參考圖起稿', 'Start from a reference', '参考図から作成')} onClick={reference} disabled={controls}>
                <FileUp />
                {t('参考图', '參考圖', 'Reference', '参考図')}
              </button>
              {!traced && <button title={t('按尺寸绘制', '依尺寸繪製', 'Draw to size', '寸法を指定')} disabled={controls} onClick={() => show('params')}>
                <Settings2 />
                {t('参数绘图', '參數繪圖', 'Dimensions', '寸法指定')}
              </button>}
            </div>
          </div>
          <div className="conversation" ref={messages}>
            {!p.messages.length && (
              <div className="bubble assistant">
                <p>{t('告诉我户型总宽、进深和房间需求。也可以提供面积，我会估算宽深，供你确认。', '告訴我總面寬、進深和房間需求。也可以提供面積，我會估算寬深供你確認。', 'Give me the width, depth and rooms you need. If you only know the area, I can estimate the dimensions for you to review.', '間口、奥行き、必要な部屋を教えてください。面積だけでも、確認用の寸法を提案できます。')}</p>
              </div>
            )}
            {p.messages.map((m, i) => (
              <div key={i} className={'bubble ' + m.role}>
                {m.source && (
                  <small>
                    <Sparkles />
                    {label(m.source.replace(/ · 参数复核$/, ''))}
                    {m.source.endsWith(' · 参数复核') && t(' · 参数复核', ' · 參數複核', ' · Parameters checked', ' · パラメーター確認済み')}
                  </small>
                )}
                <p>{m.role === 'user' ? m.content : studioMessage(m.content)}</p>
              </div>
            ))}
            {busy && (
              <div className="thinking">
                <i />
                {status === 'opening'
                  ? t('正在打开图纸…', '正在開啟圖紙…', 'Opening drawing…', '図面を開いています…')
                  : status === 'drawing'
                    ? t('正在计算图纸…', '正在計算圖紙…', 'Calculating layout…', '図面を計算しています…')
                    : status + t(' 正在理解需求…', ' 正在理解需求…', ' is reading your request…', ' がリクエストを確認中…')}
              </div>
            )}
          </div>
          {error && <p className="error">{localMessage(error)}</p>}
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
                    <button key={s.intent} disabled={busy} onClick={() => quick(s)}>
                      {s.text}
                    </button>
                  ))}
                </div>
              )}
              <div className="composer">
                <textarea
                  aria-label={t('输入改图要求', '輸入修改需求', 'Describe your changes', '図面の変更内容')}
                  value={text}
                  ref={input}
                  onChange={(e) => {
                    setIntent(undefined)
                    type(e.target.value)
                  }}
                  maxLength={600}
                  rows={3}
                  placeholder={placeholder}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      run(text, choice?.intent)
                    }
                  }}
                />
                <div className="prompt-foot">
                  <ModeChoice {...{ model, mode, setMode }} />
                  {busy ? (
                    <button className="send" onClick={() => request.current?.abort()} title={t('停止', '停止', 'Stop', '停止')}>
                      <Square />
                    </button>
                  ) : (
                    <button
                      className="send"
                      aria-label={t('发送', '傳送', 'Send', '送信')}
                      disabled={!text.trim()}
                      onClick={() => run(text, choice?.intent)}
                    >
                      <ArrowUp />
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
          <div className="chat-note">{t('方案参考 · 施工前请由专业人员复核', '方案僅供參考 · 施工前請由專業人員複核', 'Draft only · Get professional review before building', '参考用 · 施工前に専門家の確認が必要です')}</div>
        </aside>
      </main>
      <footer className="studio-foot">
        <span>
          {active?.kind === 'trace'
            ? t('原图还原　·　选区 ', '原圖重建　·　選區 ', 'Traced plan　·　Selection ', '図面トレース　·　範囲 ') +
              active.width + ' × ' + active.depth + ' mm　·　' + active.doors.length +
              t(' 扇平开门', ' 扇平開門', active.doors.length === 1 ? ' hinged door' : ' hinged doors', ' 枚の開き戸')
            : active
            ? layoutName(active) +
              '　·　' +
              active.width +
              ' × ' +
              active.depth +
              t(' mm　·　外轮廓 ', ' mm　·　外輪廓 ', ' mm　·　Footprint ', ' mm　·　外形面積 ') +
              ((active.width * active.depth) / 1e6).toFixed(2) +
              ' m²'
            : t('绘图单位　mm', '繪圖單位　mm', 'Drawing units　mm', '作図単位　mm')}
        </span>
        <span>
          {storageError
            ? t('浏览器存储不足，请下载工程', '瀏覽器空間不足，請下載專案', 'Storage full. Download the project.', '空き容量不足です。プロジェクトを保存してください')
            : draft
              ? t('修改待确认', '修改待確認', 'Changes pending', '変更の確認待ち')
              : plan
                ? t('已保存到本机浏览器', '已儲存至此瀏覽器', 'Saved in this browser', 'ブラウザーに保存済み')
                : t('新建图纸', '新增圖紙', 'New drawing', '新規図面')}
        </span>
      </footer>
      {menu === 'params' && <Params close={close} submit={run} />}
      {menu === 'rename' && (
        <Dialog title={t('重命名图纸', '重新命名圖紙', 'Rename drawing', '図面名を変更')} close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) {
                update({ ...p, name: name.trim() === label(p.name) ? p.name : name.trim() })
                close()
              }
            }}
          >
            <input
              className="name-field"
              maxLength={32}
              required
              autoFocus
              aria-label={t('图纸名称', '圖紙名稱', 'Drawing name', '図面名')}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
            <div className="buttons">
              <button className="primary">{t('保存名称', '儲存名稱', 'Save name', '名前を保存')}</button>
            </div>
          </form>
        </Dialog>
      )}
      {menu === 'history' && (
        <Dialog title={t('版本历史', '版本記錄', 'Revision history', 'バージョン履歴')} close={close}>
          <p className="muted">{t('选择版本回看。在旧版本应用新修改会替换后续版本。', '選擇版本查看。若在舊版本套用新修改，將取代之後的版本。', 'Select a revision to view it. Applying changes to an earlier revision replaces later ones.', '履歴から図面を選択できます。古い版に変更を適用すると、それ以降の版は置き換わります。')}</p>
          <div className="project-list">
            {p.versions
              .map((v, i) => (
                <button key={i} disabled={controls} onClick={() => gotoVersion(i)}>
                  <b>R{i}</b>
                  <div>
                    {studioMessage(v.title)}
                    <small>{new Date(v.time).toLocaleString(locale())}</small>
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
