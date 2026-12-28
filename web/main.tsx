import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { FileUp, FolderOpen, Plus, ArrowUpRight } from 'lucide-react'
import {
  api,
  readProjects,
  newProject,
  Mode,
  Credential,
  Model,
  Layout,
  Project,
  Drawing,
  Result,
  layoutName,
  errorText,
} from './core'
import Home from './Home'
import { Dialog, Access } from './shared'
import Connect from './Connect'
import Reference from './Reference'
import './styles.css'
import './access.css'
const Studio = lazy(() => import('./Studio'))

const defaultModel: Model = { name: '', enabled: false, device: 'none', loading: false }
type Opening = { project: Project; layout?: Layout; prompt?: string; initialDrawing?: Drawing }

function App() {
  const [server, setModel] = useState(defaultModel)
  const [access, setAccess] = useState<Credential>()
  const [panel, open] = useState<'api' | 'ref'>()
  const model: Model = access
    ? { ...defaultModel, name: access.model, device: 'external', enabled: true }
    : server
  const [choice, choose] = useState<Mode>()
  const mode = choice ?? (model.enabled ? 'ai' : 'local')
  const [files, showFiles] = useState(false)
  const [error, warn] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const [opening, setOpening] = useState<Opening | undefined>(() =>
    location.hash === '#studio' ? { project: readProjects()[0] || newProject() } : undefined,
  )
  useEffect(() => {
    let stopped = false
    async function update() {
      try {
        const m = await api<Model>('status')
        if (!stopped) {
          setModel(m)
        }
      } catch {
        if (!stopped) setModel(defaultModel)
      }
    }
    update()
    function hash() {
      if (location.hash !== '#studio') setOpening(undefined)
      else setOpening((prev) => prev ?? { project: readProjects()[0] || newProject() })
    }
    window.addEventListener('hashchange', hash)
    return () => {
      stopped = true
      window.removeEventListener('hashchange', hash)
    }
  }, [])
  function enter(o: Opening) {
    setOpening(o)
    showFiles(false)
    warn('')
    location.hash = 'studio'
    window.scrollTo(0, 0)
  }
  function start(layout?: Layout, prompt?: string, name?: string) {
    if (!layout && !prompt && !name && !opening && readProjects().length)
      enter({ project: readProjects()[0] })
    else enter({ project: newProject(name), layout, prompt })
  }
  const openFiles = () => {
    warn('')
    showFiles(true)
  }
  function openResult(result: Result, name: string) {
    if (!result.plan || !result.drawing) throw Error('无法读取图纸。')
    const p = newProject(name.slice(0, 32))
    const restored = result.plan.kind === 'trace'
    p.versions = [{ plan: result.plan, title: restored ? '原图还原' : '导入工程', time: Date.now() }]
    p.at = 0
    if (restored) {
      const n = result.plan.doors.length
      const fit = result.drawing.scene.furniture.length
        ? '可在平面或三维中拖动家具，也可以选中后说「向右移 200 毫米」。家具为布置建议，可随时隐藏。'
        : '未找到适合自动布置家具的区域。'
      p.messages = [{role:'assistant', content:
        '已按原图建模。' + (n ? '识别到 ' + n + ' 扇平开门，点选或输入门号可移门、改门宽。' : '未识别到可编辑的平开门。') +
        fit + '墙高为示意值，请复核墙窗位置。'}]
    }
    open(undefined)
    enter({ project: p, initialDrawing: result.drawing })
  }
  async function importProject(file: File) {
    try {
      if (file.size > 2 * 1024 * 1024) throw Error('工程文件太大。')
      const data = JSON.parse(await file.text())
      const source = data?.drawing || data
      const result = source?.paths && 'mmPerPixel' in source
        ? await api('trace/studio', source)
        : await api('render', { plan: data?.plan || data })
      openResult(result,
        file.name
          .replace(/^LinoCAD-(.+)-R\d+\.json$/i, '$1')
          .replace(/\.json$/i, '')
          .slice(0, 32),
      )
    } catch (e) {
      warn(e instanceof SyntaxError ? '文件不是有效的 JSON。' : errorText(e))
    }
  }
  const common = { model, mode, setMode: choose, openFiles, start }
  function useReference(layout: Layout, name: string, ai: boolean) {
    open(undefined)
    const { width, depth, bedrooms, bathrooms, study } = layout
    if (ai) {
      const prompt =
        '按参考图尺寸画一套 ' +
        width +
        ' mm × ' +
        depth +
        ' mm 的' +
        bedrooms +
        '室一厅' +
        bathrooms +
        '卫' +
        (study ? '，另带书房' : '') +
        '。'
      start(undefined, prompt, name)
    } else start(layout, undefined, name)
  }
  return (
    <Access.Provider value={{ access, configure: () => open('api'), reference: () => open('ref'), openResult }}>
      {opening ? (
        <Suspense fallback={<div className="loading">正在打开工作台…</div>}>
          <Studio
            key={opening.project.id}
            {...opening}
            {...common}
            home={() => {
              location.hash = ''
              setOpening(undefined)
            }}
          />
        </Suspense>
      ) : (
        <Home {...common} />
      )}
      {panel === 'api' && (
        <Connect
          current={access}
          close={() => open(undefined)}
          apply={(cfg) => {
            setAccess(cfg)
            choose(cfg ? 'ai' : 'local')
            open(undefined)
          }}
        />
      )}
      {panel === 'ref' && (
        <Reference
          close={() => open(undefined)}
          run={useReference}
          aiName={
            mode === 'ai' && model.enabled
              ? access?.provider === 'linoroute'
                ? 'LinoRouteAPI'
                : 'DeepSeek'
              : undefined
          }
        />
      )}
      {files && (
        <Dialog title="我的图纸" close={() => showFiles(false)}>
          <p className="muted">保存在此浏览器。可导入工程 JSON 或已标定的还原图 JSON。</p>
          <div className="project-list">
            {readProjects().map((p) => (
              <button key={p.id} onClick={() => enter({ project: p })}>
                <FolderOpen size={19} />
                <div>
                  {p.name}
                  <small>
                    {p.at >= 0 ? layoutName(p.versions[p.at].plan) : '待绘制'}　·　
                    {new Date(p.modified).toLocaleDateString()}
                  </small>
                </div>
                <ArrowUpRight size={17} />
              </button>
            ))}
            {!readProjects().length && <p>还没有保存的图纸，可新建或导入工程。</p>}
          </div>
          {error && <p className="error">{error}</p>}
          <div className="buttons">
            <button className="outline" onClick={() => input.current?.click()}>
              <FileUp />
              导入工程 JSON
            </button>
            <button className="primary" onClick={() => enter({ project: newProject() })}>
              <Plus />
              新建图纸
            </button>
          </div>
          <input
            type="file"
            accept=".json,application/json"
            ref={input}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) importProject(f)
              e.target.value = ''
            }}
          />
        </Dialog>
      )}
    </Access.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
