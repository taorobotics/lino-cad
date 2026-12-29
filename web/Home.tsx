import { createElement, useState, useEffect, useRef, useContext } from 'react'
import {
  ArrowRight,
  ChevronRight,
  Github,
  ArrowUp,
  FileCheck2,
  FolderOpen,
  Plus,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Layers2,
  Shapes,
  Sparkles,
  FileUp,
  KeyRound,
  CodeXml,
  Box,
  DraftingCompass,
  Menu,
  X,
} from 'lucide-react'
import House from './House'
import LanguagePicker from './LanguagePicker'
import { briefs, label, locale, localSvg, t } from './i18n'
import { guide, serviceList } from './homeText'
import { api, layoutName, Model, sample, Drawing, Layout } from './core'
import { Access, Brand, ModeChoice } from './shared'
import type { Mode } from './core'

type HomeProps = {
  start: (layout?: Layout, prompt?: string, name?: string) => void
  openFiles: () => void
  model: Model
  mode: Mode
  setMode: (m: Mode) => void
}

function Sponsors() {
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    // A shared Pages URL can arrive before React has mounted this fragment.
    if (location.hash === '#linoroute') section.current?.scrollIntoView({ behavior: 'instant' })
  }, [])
  return (
    <aside ref={section} id="linoroute" aria-labelledby="sponsor-title" className="wrap sponsors">
      <div className="sponsor-heading">
        <h2 id="sponsor-title">{t('赞助商','贊助商','Sponsors','スポンサー')}</h2>
        <p>{t('两项 LinoRoute 服务均由 Lino CAD 作者运营。免费绘图无需购买。','兩項服務皆由 Lino CAD 作者營運。免費繪圖不需購買。','The creator of Lino CAD runs both services. You can draw for free without a purchase.','いずれも Lino CAD の作者が運営しています。無料の作図に購入は不要です。')}</p>
      </div>
      <div className="offers">
        {serviceList().map(({ href, art, title, description, note, action }) => (
          <a key={href} className="offer" href={href} target="_blank" rel="sponsored noopener noreferrer">
            <img
              src={import.meta.env.BASE_URL + 'linoroute/linoroute-' + art + '.svg'}
              width="880"
              height="384"
              loading="lazy"
              alt="LinoRoute"
            />
            <h3>{title}</h3>
            <p>{description}</p>
            <small>{note}</small>
            <span>{action} <ArrowRight aria-hidden="true" /></span>
          </a>
        ))}
      </div>
    </aside>
  )
}

const templates = [
  { name: '南园住宅', layout: sample },
  { name: '梧桐公寓', layout: { ...sample, width: 12000, depth: 8000, bedrooms: 2 } },
  {
    name: '林间居所',
    layout: { ...sample, width: 13800, depth: 9300, bedrooms: 3, bathrooms: 2, study: false },
  },
]
function PlanPreview({ layout }: { layout: Layout }) {
  const [d, set] = useState<Drawing>()
  useEffect(() => {
    if (import.meta.env.MODE === 'pages') {
      // Keep the homepage lightweight. Only the editor needs the Python runtime.
      fetch(import.meta.env.BASE_URL + 'previews/' + layout.width + '.json')
        .then((res) => res.json()).then(set).catch(() => {})
      return
    }
    api('plan', { command: { op: 'create', ...layout } })
      .then((r) => set(r.drawing))
      .catch(() => {})
  }, [layout])
  return d ? (
    <svg aria-hidden="true" viewBox={d.viewBox.join(' ')} dangerouslySetInnerHTML={{ __html: localSvg(d.svg) }} />
  ) : (
    <Shapes size={48} strokeWidth={1} />
  )
}
export default function Home({ start, openFiles, model, mode, setMode }: HomeProps) {
  const { reference, configure } = useContext(Access)
  const [replay, trigger] = useState(0)
  const [paused, pause] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [text, setText] = useState('')
  const prompt = useRef<HTMLTextAreaElement>(null)
  const [flat, setFlat] = useState(false)
  const [menu, setMenu] = useState(false)
  const defaultBrief = t(...briefs[1])
  const [preset, pick] = useState<number>()
  const promptText = preset === undefined ? text : t(...briefs[preset])
  const send = () => start(undefined, promptText.trim() || defaultBrief)
  const drawingName = label(templates[0].name)
  const playLabel = paused ? t('播放','播放','Play','再生') : t('暂停','暫停','Pause','一時停止')
  const download = t('下载源码','下載原始碼','Source ZIP','ソースを入手')
  const sourcePath = import.meta.env.BASE_URL + 'downloads/LinoCAD-source-v0.7.zip'
  const files = t('我的图纸','我的圖面','My plans','マイ図面')
  const startLabel = t('开始绘图','開始繪圖','Draw plan','作図する')
  const newDrawing = t('新建图纸','新增圖面','New plan','新規作成')
  const repository = 'https://github.com/taorobotics/lino-cad'
  const nav = [
    ['features', t('功能','功能','Features','機能')],
    ['examples', t('户型示例','格局範例','Examples','間取り例')],
    ['help', t('使用指南','使用指南','Guide','ガイド')],
    ['linoroute', t('赞助商','贊助商','Sponsors','スポンサー')],
  ]
  const openHouse = () => start(sample, undefined, templates[0].name)
  const replayHouse = () => {
    setFlat(false)
    trigger((x) => x + 1)
    pause(false)
  }
  return (
    <div className="home">
      <div className="intro">
        <div className="wrap">
          <header className="home-header" onKeyDown={e => { if (e.key === 'Escape') setMenu(false) }}
            onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false) }}>
            <Brand onClick={() => { setMenu(false); window.scrollTo({ top: 0 }) }} />
            <nav id="site-nav" data-open={menu} onClick={() => setMenu(false)}>
              {nav.map(([id, title]) => <a key={id} href={'#' + id}>{title}</a>)}
              <a href={sourcePath} download><CodeXml />{download}</a>
            </nav>
            <div className="group" onFocus={e => { if (!e.target.closest('.home-menu')) setMenu(false) }}>
              <LanguagePicker />
              <button className="files" title={files} aria-label={files} onClick={openFiles}>
                <FolderOpen /><span>{files}</span>
              </button>
              <button className="primary" onClick={() => start()}>
                {t('进入工作台','進入工作區','Open studio','作業画面へ')} <ArrowRight />
              </button>
              <button className="home-menu" aria-expanded={menu} aria-controls="site-nav"
                aria-label={t('网站导航','網站導覽','Navigation','ナビゲーション')} onClick={() => setMenu(!menu)}>
                {menu ? <X /> : <Menu />}
              </button>
            </div>
          </header>
          <main className="hero">
            <div className="copy">
              <div className="kicker">
                <span />
                {t('免费开源　/　AI 户型设计与制图','免費開源　/　AI 室內格局設計','Free & open source　/　AI floor planner','無料・オープンソース　/　AI 間取り設計')}
              </div>
              <h1>
                {t('一句话，画出','一句話，畫出','Describe a home.','ひと言で、')}
                <br />
                {t('能编辑的户型图。','可編輯的平面圖。','See it take shape.','間取りを描く。')}
              </h1>
              <p>{t('从文字、图片或 PDF 起稿。平面图与 3D 模型同步更新，免费导出带标注的 DXF。','用文字、圖片或 PDF 起稿。平面圖與 3D 模型同步更新，免費匯出含標註的 DXF。','Start with a prompt, image or PDF. Edit in 2D and 3D, then export a dimensioned DXF for free.','文章、画像、PDF から作図。平面図と 3D モデルが連動し、寸法付き DXF を無料で書き出せます。')}</p>
              <div className="home-input">
                <textarea
                  ref={prompt}
                  value={promptText}
                  onChange={(e) => { pick(undefined); setText(e.target.value) }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      send()
                    }
                  }}
                  rows={2}
                  maxLength={600}
                  aria-label={t('描述想画的户型','描述想畫的格局','Describe your floor plan','希望の間取りを入力')}
                  placeholder={defaultBrief}
                />
                <div className="prompt-foot">
                  <ModeChoice {...{ model, mode, setMode }} />
                  <button className="ref-open" onClick={reference}>
                    <FileUp />
                    {t('参考图','參考圖','Import','図面読込')}
                  </button>
                  <button className="send" onClick={send} aria-label={startLabel}>
                    {startLabel}
                    <ArrowUp size={17} strokeWidth={2.3} />
                  </button>
                </div>
              </div>
              <div className="try">
                <span>{t('试试','試試','Try','例')}</span>
                {templates.map((item, i) => (
                  <button
                    key={item.name}
                    onClick={() => {
                      pick(i)
                      prompt.current?.focus()
                    }}
                  >
                    {[t('一室一书房','一房一書房','1 bed + study','寝室 1＋書斎'), t('两室一厅','兩房一廳','2 beds','寝室 2'), t('三室两卫','三房兩衛','3 beds, 2 baths','寝室 3・浴室 2')][i]}
                  </button>
                ))}
              </div>
              <div className="access-strip">
                <button onClick={configure}>
                  <KeyRound />
                  {model.enabled ? t('API 设置','API 設定','API settings','API 設定') : t('接入自己的 API','接入自己的 API','Connect API','API 接続')}
                </button>
                <div className="service-links" role="group" aria-label={t('赞助商 LinoRoute，作者自营','贊助商 LinoRoute，作者自營','LinoRoute · services by the creator','作者運営の LinoRoute')}>
                  {serviceList().map(({ href, title, note }, index) => (
                    <a
                      key={href}
                      href={href}
                      target="_blank"
                      rel="sponsored noopener noreferrer"
                      title={'LinoRoute · ' + note}
                    >
                      {index === 0 && <span>LinoRoute</span>}
                      {title} <ChevronRight aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
            <div className="modelbox" data-flat={flat}>
              <div className="view-tabs" role="group" aria-label={t('示例视图','範例視圖','Sample view','表示切り替え')}>
                <button aria-pressed={!flat} onClick={() => setFlat(false)}><Box />3D</button>
                <button aria-pressed={flat} onClick={() => setFlat(true)}><DraftingCompass />2D</button>
              </div>
              <div className="axon" />
              <House replay={replay} paused={paused || flat} onOpen={openHouse} />
              <svg className="axislines" viewBox="0 0 1000 800" fill="none" aria-hidden="true">
                {['11 200', '7 600'].map(label => (
                  <g className="measure" key={label}>
                    <path stroke="#708d92" strokeWidth="1.15" />
                    <path stroke="#708d92" strokeWidth="2.6" />
                    <text y="42" fill="#405d66" textAnchor="middle" fontSize="19">{label}</text>
                  </g>
                ))}
                <g className="pin">
                  <path stroke="#00786a" strokeWidth="1.6" />
                  <g>
                    <circle r="18" fill="#00695e" opacity=".21" />
                    <circle r="8" fill="#047c71" stroke="white" strokeWidth="3" />
                  </g>
                </g>
              </svg>
              <button className="pin-label" onClick={openHouse}>
                {label('书房门')} D03 <b>+300 mm</b>
                <ChevronRight size={15} />
              </button>
              {flat && <button className="preview-flat" onClick={openHouse} aria-label={t('打开平面图','開啟平面圖','Open floor plan','平面図を開く')}>
                <PlanPreview layout={sample} />
              </button>}
            </div>
          </main>
          <div className="strip">
            <span>
              <b>A01</b>
              <i />
              {drawingName} <small> /　{flat ? t('平面图','平面圖','Floor plan','平面図') : t('轴测示意','軸測示意','Axonometric','立体図')}　·　mm</small>
            </span>
            {!flat && <div className="transport">
              <button
                title={playLabel}
                aria-label={playLabel}
                onClick={() => {
                  if (paused && !replay && matchMedia('(prefers-reduced-motion: reduce)').matches)
                    replayHouse()
                  else pause(!paused)
                }}
              >
                {paused ? <Play /> : <Pause />}
              </button>
              <button onClick={replayHouse} title={t('重播建造过程','重播建造過程','Replay build','建設アニメを再生')}>
                <RotateCcw />
                {t('重播','重播','Replay','再生し直す')}
              </button>
            </div>}
            <button onClick={openHouse}>
              {t('打开示例图纸','開啟範例圖面','Open sample','例を開く')} <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
      <section id="features" className="wrap content">
        <div className="features">
          {[
            [<Sparkles />, t('对话与参考图','對話與參考圖','Start from a brief','文章・図面から'),
              t('用文字起稿，或上传图片、PDF，按原图提取墙线和门窗。','輸入需求，或上傳圖片、PDF，依原圖擷取牆線及門窗。','Type a prompt or trace walls, doors and windows from an image or PDF.','文章を入力するか、画像や PDF から壁・ドア・窓を読み取ります。')],
            [<Layers2 />, t('双视图联动','雙視圖連動','Work in two views','平面と立体を連動'),
              t('播放当前户型的三维建造动画，在平面图与 3D 视图中核对门位。','播放 3D 建造動畫，在平面圖與 3D 視圖中核對門位。','Watch your plan assemble in 3D. Check door positions against the drawing.','建物が立ち上がる様子を再生し、ドアの位置を両方の図で確認できます。')],
            [<Ruler />, t('局部改图','局部修改','Refine the details','細部を調整'),
              t('移动门洞、调门宽或调整家具。对比前后差异，再应用修改。','移動門洞、調整門寬或家具。確認前後差異，再套用變更。','Move a door, change its width or adjust furniture. Compare before applying edits.','ドアの位置や幅、家具の配置を変更し、確定前に差分を確認できます。')],
            [<FileCheck2 />, t('CAD 交付','CAD 交付','Export to CAD','CAD に書き出し'),
              t('导出保留原生标注的分层 DXF，或保存工程文件，随时接着画。','匯出保留原生標註的分層 DXF，或儲存專案以便日後編輯。','Download a layered DXF with native dimensions, or save the editable project.','寸法を保ったレイヤー付き DXF の出力や、プロジェクトの保存ができます。')],
          ].map(([ico, t, d]) => (
            <div key={String(t)}>
              {ico}
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="samples" id="examples">
        <div className="wrap content">
          <div className="section-title">
            <h2>{t('选一套户型，开始改图。','選一個格局，開始編輯。','Choose a plan to edit.','間取りを選んで編集。')}</h2>
            <button onClick={() => start(undefined, undefined, '未命名户型')}>
              <Plus size={18} />
              {newDrawing}
            </button>
          </div>
          <div className="templates">
            {templates.map((t) => (
              <button key={t.name} onClick={() => start(t.layout, undefined, t.name)}>
                <div className="sample">
                  <PlanPreview layout={t.layout} />
                </div>
                <div className="sample-name">
                  <div>
                    <h3>{label(t.name)}</h3>
                    <p>
                      {layoutName(t.layout)}　·　{((t.layout.width * t.layout.depth) / 1e6).toFixed(1)} m²
                    </p>
                  </div>
                  <ChevronRight />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="wrap content faq" id="help">
        <h2>{t('使用指南','使用指南','Quick guide','使い方')}</h2>
        <div>
          {guide().map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Plus size={19} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <Sponsors />
      <div className="wrap">{createElement("author-codes", {lang: locale()})}</div>
      <footer className="wrap">
        <Brand onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />
        <div className="footer-links">
          <a href={repository} target="_blank" rel="noreferrer"><Github aria-hidden="true" /> GitHub</a>
          <a href={repository + (locale() === 'zh' ? '#readme' : '/blob/main/i18n/README.' + locale() + '.md')}
            target="_blank" rel="noreferrer">{t('项目文档','專案文件','Documentation','ドキュメント')}</a>
          <a href={sourcePath} download>{download}</a>
        </div>
        <span>MIT　/　v0.7.0</span>
      </footer>
    </div>
  )
}
