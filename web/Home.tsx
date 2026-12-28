import { useState, useEffect, useRef, useContext } from 'react'
import {
  ArrowUpRight,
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
} from 'lucide-react'
import House from './House'
import { api, example, layoutName, Model, sample, Drawing, Layout } from './core'
import { Access, Brand, ModeChoice } from './shared'
import type { Mode } from './core'

type HomeProps = {
  start: (layout?: Layout, prompt?: string, name?: string) => void
  openFiles: () => void
  model: Model
  mode: Mode
  setMode: (m: Mode) => void
}

const services = [
  {
    href: 'https://linoroute.com/',
    art: 'gateway',
    title: 'API 中转站',
    description: '用一个 API 密钥调用 DeepSeek、GPT、Claude 等模型。',
    note: '按调用量计费，可直接接入 Lino CAD，无需购买会员。',
    action: '查看接入方式',
  },
  {
    href: 'https://shop.linoroute.com/',
    art: 'membership',
    title: 'AI 会员代充',
    description: '开通或续费 ChatGPT、Claude、Gemini 会员，在官网或 App 使用。',
    note: '会员不含 API 额度。暂不支持在中国大陆购买或使用。',
    action: '查看会员套餐',
  },
]

function Sponsors() {
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    // A shared Pages URL can arrive before React has mounted this fragment.
    if (location.hash === '#linoroute') section.current?.scrollIntoView({ behavior: 'instant' })
  }, [])
  return (
    <aside ref={section} id="linoroute" aria-labelledby="sponsor-title" className="wrap sponsors">
      <div className="sponsor-heading">
        <h2 id="sponsor-title">赞助商</h2>
        <p>两项 LinoRoute 服务均由 Lino CAD 作者运营。免费绘图无需购买。</p>
      </div>
      <div className="offers">
        {services.map(({ href, art, title, description, note, action }) => (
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
            <span>{action} <ArrowUpRight aria-hidden="true" /></span>
          </a>
        ))}
      </div>
    </aside>
  )
}

const templates = [
  { name: '南园住宅', layout: sample, txt: '画一套 11.2 米 × 7.6 米的一室一厅，另带书房。' },
  { name: '梧桐公寓', layout: { ...sample, width: 12000, depth: 8000, bedrooms: 2 }, txt: example },
  {
    name: '林间居所',
    layout: { ...sample, width: 13800, depth: 9300, bedrooms: 3, bathrooms: 2, study: false },
    txt: '画一套 13.8 米 × 9.3 米的三室一厅两卫。',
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
    <svg aria-hidden="true" viewBox={d.viewBox.join(' ')} dangerouslySetInnerHTML={{ __html: d.svg }} />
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
  const send = () => start(undefined, text.trim() || example)
  const openHouse = () => start(sample, undefined, templates[0].name)
  const replayHouse = () => {
    trigger((x) => x + 1)
    pause(false)
  }
  return (
    <div className="home">
      <div className="intro">
        <div className="wrap">
          <header className="home-header">
            <Brand onClick={() => window.scrollTo({ top: 0 })} />
            <nav>
              <a href="#features">功能</a>
              <a href="#examples">户型示例</a>
              <a href="#help">使用指南</a>
              <a href="#linoroute">赞助商</a>
              <a href={import.meta.env.BASE_URL + 'downloads/LinoCAD-source-v0.7.zip'} download>
                <CodeXml />
                下载源码
              </a>
            </nav>
            <div className="group">
              <button className="files" onClick={openFiles}>
                <FolderOpen size={17} />
                我的图纸
              </button>
              <button className="primary" onClick={() => start()}>
                进入工作台
                <ArrowUpRight size={17} />
              </button>
            </div>
          </header>
          <main className="hero">
            <div className="copy">
              <div className="kicker">
                <span />
                免费开源　/　AI 户型设计与制图
              </div>
              <h1>
                一句话，画出
                <br />
                能编辑的户型图。
              </h1>
              <p>用中文或参考图起稿，看户型在 3D 中成形。修改自动同步，免费导出带标注的 DXF。</p>
              <div className="home-input">
                <textarea
                  ref={prompt}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      send()
                    }
                  }}
                  rows={2}
                  maxLength={600}
                  aria-label="描述想画的户型"
                  placeholder={example}
                />
                <div className="prompt-foot">
                  <ModeChoice {...{ model, mode, setMode }} />
                  <button className="ref-open" onClick={reference}>
                    <FileUp />
                    参考图
                  </button>
                  <button className="send" onClick={send} aria-label="开始绘图">
                    开始绘图
                    <ArrowUp size={17} strokeWidth={2.3} />
                  </button>
                </div>
              </div>
              <div className="try">
                <span>试试</span>
                {templates.map((t) => (
                  <button
                    key={t.name}
                    onClick={() => {
                      setText(t.txt)
                      prompt.current?.focus()
                    }}
                  >
                    {['一室一书房', '两室一厅', '三室两卫'][t.layout.bedrooms - 1]}
                  </button>
                ))}
              </div>
              <div className="access-strip">
                <button onClick={configure}>
                  <KeyRound />
                  {model.enabled ? 'API 设置' : '接入自己的 API'}
                </button>
                <div className="service-links" role="group" aria-label="赞助商 LinoRoute，作者自营">
                  {services.map(({ href, title, note }, index) => (
                    <a
                      key={href}
                      href={href}
                      target="_blank"
                      rel="sponsored noopener noreferrer"
                      title={'LinoRoute · ' + note}
                    >
                      {index === 0 && <span>LinoRoute</span>}
                      {title} <ArrowUpRight aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
            <div className="modelbox">
              <div className="axon" />
              <House replay={replay} paused={paused} onOpen={openHouse} />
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
                书房门 D03 <b>+300 mm</b>
                <ArrowUpRight size={15} />
              </button>
            </div>
          </main>
          <div className="strip">
            <span>
              <b>A01</b>
              <i />
              南园住宅 <small>　/　轴测示意　·　单位 mm</small>
            </span>
            <div className="transport">
              <button
                title={paused ? '播放' : '暂停'}
                aria-label={paused ? '播放' : '暂停'}
                onClick={() => {
                  if (paused && !replay && matchMedia('(prefers-reduced-motion: reduce)').matches)
                    replayHouse()
                  else pause(!paused)
                }}
              >
                {paused ? <Play /> : <Pause />}
              </button>
              <button onClick={replayHouse} title="重播建造过程">
                <RotateCcw />
                重播
              </button>
            </div>
            <button onClick={openHouse}>
              打开示例图纸 <ArrowUpRight size={16} />
            </button>
          </div>
        </div>
      </div>
      <section id="features" className="wrap content">
        <div className="features">
          {[
            [
              <Sparkles />,
              '对话与参考图',
              '用中文起稿，或上传户型图片、PDF，按原图提取墙线和门窗，叠图核对。',
            ],
            [<Layers2 />, '双视图联动', '播放当前户型的三维建造动画，在平面图与 3D 视图中核对门位。'],
            [<Ruler />, '局部改图', '移动门洞、调整门宽或修改房名。先对比，再确认，尺寸标注自动更新。'],
            [<FileCheck2 />, 'CAD 交付', '导出保留原生标注的分层 DXF，或保存工程文件，随时接着画。'],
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
            <h2>选一套户型，开始改图。</h2>
            <button onClick={() => start(undefined, undefined, '未命名户型')}>
              <Plus size={18} />
              新建图纸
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
                    <h3>{t.name}</h3>
                    <p>
                      {layoutName(t.layout)}　·　{((t.layout.width * t.layout.depth) / 1e6).toFixed(1)} m²
                    </p>
                  </div>
                  <ArrowUpRight />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="wrap content faq" id="help">
        <h2>使用指南</h2>
        <div>
          {[
            [
              '免费使用需要 API 密钥吗？',
              '规则绘图、三维预览、局部修改和导出均免费，无需密钥。要用 AI 对话，可以接入自己的 LinoRouteAPI 或 DeepSeek 官方密钥，服务商按你的账户计费。',
            ],
            [
              '可以上传自己的图纸吗？',
              '点击「参考图」上传 PDF、PNG、JPG 或 WebP（最大 24 MiB）。选页、框选、标定已知距离后，可按原图提取线稿、导出分层 DXF，或点「进入 3D 工作台」看建造动画。免费识别在本站运行，AI 还原需接入支持图片的模型。文本 DXF（最大 4 MiB）仅用于提取尺寸和房间数后重排。',
            ],
            [
              '怎样让户型图更接近我的想法？',
              '请提供总开间、进深或大约面积，再说明卧室、卫生间和书房数量。支持单层矩形户型、1–3 间卧室、1–2 个卫生间和可选书房。只给面积时会估算宽深。',
            ],
            [
              '可以看自己户型的建造动画吗？',
              '可以。首页展示南园住宅。进入工作台后，Lino CAD 根据当前工程生成三维预览。图片或 PDF 还原的工程可开关「家具示意」，在空房和自动布置之间切换。可拖动家具，也可对话移动或转向。应用修改后，平面图和 3D 视图同步更新。建造动画用于展示空间关系，实际尺寸请以图纸标注和现场复核为准。',
            ],
            [
              '能直接修改现有的 DWG 吗？',
              '可以编辑 Lino CAD 生成的户型，也可以在图片或 PDF 还原的工程上按门号移门和改门宽。下载工程 JSON 后可以重新打开，也能导出 DXF 交给其他 CAD 软件继续编辑。暂不导入第三方 DWG。',
            ],
            [
              '图纸存在哪里？',
              import.meta.env.MODE === 'pages'
                ? '工程与版本保存在当前浏览器。免费绘图、识图和导出在你的设备上运行。使用 AI 时，浏览器将密钥、要求与相关图纸参数直接发送给所选服务商，参数户型还会附带近期对话。AI 还原会发送选区图像和候选线条。刷新后需重新输入密钥。'
                : '工程与版本保存在当前浏览器。规则模式由本站后端计算。接入 AI 时，本站会把密钥、当前要求、绘图所需的房间、门洞或家具参数转发给所选服务商。参数户型还会附带近期对话。应用不存储密钥，刷新后需重新输入。',
            ],
            [
              '可以用于施工吗？',
              '本工具用于方案讨论与制图参考。面积按示意几何计算。请核实现场尺寸，由具备资质的专业人员复核安全和规范要求。',
            ],
          ].map(([q, a]) => (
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
      <footer className="wrap">
        <Brand onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} />
        <a href="https://github.com/taorobotics/lino-cad" target="_blank" rel="noreferrer">
          MIT 开源 · GitHub ↗
        </a>
        <span>v0.7.0</span>
      </footer>
    </div>
  )
}
