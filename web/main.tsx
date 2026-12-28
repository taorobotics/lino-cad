import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { FileUp, FolderOpen, Plus, ChevronRight } from 'lucide-react'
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
import { t, label, locale, languages, updateDocument, useLocale } from './i18n'
import Home from './Home'
import { Dialog, Access } from './shared'
import Connect from './Connect'
import Reference from './Reference'
import './styles.css'
import './access.css'
import './home.css'
const Studio = lazy(() => import('./Studio'))

const defaultModel: Model = { name: '', enabled: false, device: 'none', loading: false }
type Opening = { project: Project; layout?: Layout; prompt?: string; promptIntent?: string; initialDrawing?: Drawing }

function App() {
  const language = useLocale()
  useEffect(updateDocument, [language])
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
    if (!result.plan || !result.drawing) throw Error(t('无法读取图纸。','無法讀取圖面。','Cannot read this drawing.','図面を読み込めません。'))
    const p = newProject(name.slice(0, 32))
    const restored = result.plan.kind === 'trace'
    p.versions = [{ plan: result.plan, title: restored ? '原图还原' : '导入工程', time: Date.now() }]
    p.at = 0
    if (restored) {
      const n = result.plan.doors.length
      const furnished = result.drawing.scene.furniture.length > 0
      p.messages = [{ role: 'assistant', content: t(
        '已按原图建模。' + (n ? '识别到 ' + n + ' 扇平开门，点选或输入门号可移门、改门宽。' : '未识别到可编辑的平开门。') +
          (furnished ? '可在平面或三维中拖动家具，也可以选中后说「向右移 200 毫米」。家具为布置建议，可随时隐藏。' : '未找到适合自动布置家具的区域。') + '墙高为示意值，请复核墙窗位置。',
        '已依原圖建模，偵測到 ' + n + ' 扇可編輯的平開門。' + (furnished ? '可在平面或 3D 視圖拖曳家具，配置僅供參考。' : '找不到適合放置家具的空間。') + '牆高僅供示意，請核對牆窗位置。',
        'Traced the plan with ' + n + ' editable hinged doors. ' + (furnished ? 'Drag the suggested furniture in either view or hide it. ' : 'No suitable space was found for furniture. ') + 'Check wall and window positions. Wall height is illustrative.',
        '図面からモデルを作成しました。編集可能な開き戸は ' + n + ' 枚です。' + (furnished ? '家具はどちらのビューでもドラッグできます。' : '家具を置ける場所がありませんでした。') + '壁の高さは参考値です。壁と窓の位置をご確認ください。',
      ) }]
    }
    open(undefined)
    enter({ project: p, initialDrawing: result.drawing })
  }
  async function importProject(file: File) {
    try {
      if (file.size > 2 * 1024 * 1024) throw Error(t('工程文件太大。','專案檔案過大。','Project exceeds 2 MiB.','プロジェクトが 2 MiB を超えています。'))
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
      warn(e instanceof SyntaxError ? t('文件不是有效的 JSON。','檔案不是有效的 JSON。','Invalid JSON file.','JSON ファイルが無効です。') : errorText(e))
    }
  }
  const common = { model, mode, setMode: choose, openFiles, start }
  function useReference(layout: Layout, name: string, ai: boolean) {
    open(undefined)
    const { width, depth, bedrooms, bathrooms, study } = layout
    if (ai) {
      const size = width + ' mm × ' + depth + ' mm'
      const promptIntent = '按参考图尺寸画一套 ' + size + ' 的' + bedrooms + '室一厅' + bathrooms + '卫' + (study ? '，另带书房' : '') + '。'
      const prompt = t(promptIntent, '依參考圖尺寸繪製 ' + size + ' 的格局，' + layoutName(layout) + '。',
        'Use the reference dimensions (' + size + ') to draw a ' + layoutName(layout) + ' plan.',
        '参考図の寸法 ' + size + ' で、' + layoutName(layout) + 'の間取りを作成。')
      enter({ project: newProject(name), prompt, promptIntent })
    } else start(layout, undefined, name)
  }
  return (
    <Access.Provider value={{ access, configure: () => open('api'), reference: () => open('ref'), openResult }}>
      {opening ? (
        <Suspense fallback={<div className="loading">{t('正在打开工作台…','正在開啟工作區…','Opening studio…','作業画面を開いています…')}</div>}>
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
        <Dialog title={t('我的图纸','我的圖面','My plans','マイ図面')} close={() => showFiles(false)}>
          <p className="muted">{t('保存在此浏览器。可导入工程 JSON 或已标定的还原图 JSON。','圖面儲存於此瀏覽器，可匯入專案或已校正的描圖 JSON。','Saved in this browser. Import a project or a calibrated trace in JSON format.','図面はこのブラウザに保存されます。プロジェクトまたは縮尺設定済みの JSON を読み込めます。')}</p>
          <div className="project-list">
            {readProjects().map((p) => (
              <button key={p.id} onClick={() => enter({ project: p })}>
                <FolderOpen size={19} />
                <div>
                  {label(p.name)}
                  <small>
                    {p.at >= 0 ? layoutName(p.versions[p.at].plan) : t('待绘制','尚未繪製','Draft','下書き')}　·　
                    {new Date(p.modified).toLocaleDateString(languages[locale()].tag)}
                  </small>
                </div>
                <ChevronRight size={17} />
              </button>
            ))}
            {!readProjects().length && <p>{t('还没有保存的图纸，可新建或导入工程。','尚無圖面，請新增或匯入專案。','No saved plans yet. Create a plan or import a project.','保存した図面はありません。新規作成または読み込みができます。')}</p>}
          </div>
          {error && <p className="error">{error}</p>}
          <div className="buttons">
            <button className="outline" onClick={() => input.current?.click()}>
              <FileUp />
              {t("导入工程 JSON","匯入專案 JSON","Import JSON","JSON 読み込み")}
            </button>
            <button className="primary" onClick={() => enter({ project: newProject() })}>
              <Plus />
              {t("新建图纸","新增圖面","New plan","新規作成")}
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
