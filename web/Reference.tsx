import { useState } from 'react'
import { ArrowUpRight, FileUp, FileCheck2, ArrowRight } from 'lucide-react'
import { api, errorText, type Layout } from './core'
import { Dialog } from './shared'
import Trace from './Trace'

type Report = {
  width: number | null
  depth: number | null
  bedrooms: number | null
  bathrooms: number | null
  study: boolean | null
  labels: string[]
  units: string
  dimensions: number
  entities: number
  warnings: string[]
  basis: string
}
const source = 'https://zjj.sz.gov.cn/attachment/1/1212/1212601/10226254.pdf'
const studies = [
  {
    title: '九樾广场 B 户型',
    label: '两室一厅一卫',
    width: 9400,
    depth: 7100,
    bedrooms: 2,
    page: 11,
    note: '按图示尺寸链换算。矩形重排会忽略阳台、外挑和凹角。',
  },
  {
    title: '九樾广场 C 户型',
    label: '三室两厅一卫',
    width: 9200,
    depth: 8600,
    bedrooms: 3,
    page: 12,
    note: '原图为三室两厅一卫。当前模板会合并客餐厅，忽略外挑和凹角。',
  },
]

type Inputs = { width: string; depth: string; bedrooms: string; bathrooms: string; study: boolean }
type ReferenceState = { name: string; report?: Report; sample?: (typeof studies)[number] }
export default function Reference({
  close,
  run,
  aiName,
}: {
  close: () => void
  run: (layout: Layout, name: string, ai: boolean) => void
  aiName?: string
}) {
  const [base, setBase] = useState<ReferenceState>()
  const [scan, setScan] = useState<File>()
  const [fields, setFields] = useState<Inputs>({
    width: '',
    depth: '',
    bedrooms: '',
    bathrooms: '',
    study: false,
  })
  const [error, warn] = useState('')
  const [busy, setBusy] = useState(false)
  function open(state: ReferenceState) {
    warn('')
    const info = state.report || state.sample!
    setBase(state)
    setFields({
      width: String(info.width ?? ''),
      depth: String(info.depth ?? ''),
      bedrooms: String(info.bedrooms ?? ''),
      bathrooms: state.sample ? '1' : String(state.report?.bathrooms ?? ''),
      study: !!state.report?.study,
    })
  }
  async function importDrawing(file: File) {
    warn('')
    if (/\.(pdf|jpe?g|png|webp)$/i.test(file.name)) {
      if (!file.size || file.size > 24 * 1024 * 1024)
        return warn('图片和 PDF 请控制在 24 MiB 以内。')
      setScan(file)
      return
    }
    if (!/\.dxf$/i.test(file.name) || !file.size || file.size > 4 * 1024 * 1024)
      return warn('请选择图片、PDF 或不超过 4 MiB 的文本 DXF。')
    setBusy(true)
    try {
      const report = await api<Report>('reference', file)
      open({ name: file.name.replace(/\.dxf$/i, '').slice(0, 26), report })
    } catch (e) {
      warn(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  function generate(ai: boolean) {
    const values = {
      width: +fields.width,
      depth: +fields.depth,
      bedrooms: +fields.bedrooms,
      bathrooms: +fields.bathrooms,
      study: fields.study,
    }
    run(values, base!.name + ' · 重排', ai)
  }
  if (scan) return <Trace file={scan} close={() => setScan(undefined)} aiName={aiName} />
  return (
    <Dialog title={base ? '核对参考尺寸' : '参考图起稿'} close={close}>
      <div className="reference">
        {!base ? (
          <>
            <p>按原图提取墙体、门扇和窗线。选好 PDF 页码或框选图片后，可并排核对、叠图检查并导出 CAD。</p>
            <label className="upload">
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.dxf"
                disabled={busy}
                aria-label="上传户型图片、PDF 或 DXF"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) importDrawing(file)
                  e.target.value = ''
                }}
              />
              <FileUp />
              <strong>{busy ? '正在提取图纸参数…' : '选择或拖入户型图'}</strong>
              <span>PDF、PNG、JPG、WebP ≤ 24 MiB</span>
              <span>文本 DXF ≤ 4 MiB · 仅提取尺寸重排</span>
            </label>
            <p className="notice">
              {import.meta.env.MODE === 'pages' ? '文件在浏览器内处理。' : '本站处理文件后不保存原件。'}{aiName ? '选择 AI 还原时会向模型发送框选区域。' : '如需 AI 分层，请先接入支持看图的 API 并选择 AI 模式。'}
            </p>
            <a className="ref-link" href={source+'#page=11'} target="_blank" rel="noreferrer">
              下载九樾广场原图 · 上传 PDF 后选第 11 或 12 页 <ArrowUpRight />
            </a>
            <h4>
              按尺寸重新布局 <small>下方示例仅使用宽深和房数</small>
            </h4>
            <div className="study-list">
              {studies.map((s) => (
                <button key={s.page} onClick={() => open({ name: s.title, sample: s })} disabled={busy}>
                  <span>
                    {s.title}
                    <small>
                      {s.label}　{s.width} × {s.depth} mm
                    </small>
                  </span>
                  <ArrowRight />
                </button>
              ))}
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              generate((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'ai')
            }}
          >
            <div className="ref-title">
              <FileCheck2 />
              <strong>{base.name}</strong>
              <button type="button" onClick={() => setBase(undefined)}>
                更换参考图
              </button>
            </div>
            {base.report && (
              <>
                <p>
                  {base.report.entities} 图元　{base.report.dimensions} 标注　单位{' '}
                  {base.report.units === 'unknown' ? '未知' : base.report.units}
                </p>
                <p className="notice">{base.report.basis}</p>
                {!!base.report.labels.length && <p>已读房名　{base.report.labels.join(' · ')}</p>}
                {base.report.warnings.map((w) => (
                  <p className="ref-tip" key={w}>
                    {w}
                  </p>
                ))}
              </>
            )}
            {base.sample && (
              <>
                <a
                  className="ref-link"
                  href={source + '#page=' + base.sample.page}
                  target="_blank"
                  rel="noreferrer"
                >
                  深圳市住建局 · 售房说明书第 {base.sample.page} 页 <ArrowUpRight />
                </a>
                <p>按公开图纸人工录入参考尺寸。{base.sample.note}</p>
              </>
            )}
            <div className="pair">
              {(
                [
                  ['width', '开间 · mm', 6500, 24000],
                  ['depth', '进深 · mm', 5600, 18000],
                  ['bedrooms', '卧室', 1, 3],
                  ['bathrooms', '卫生间', 1, 2],
                ] as const
              ).map(([k, name, min, max]) => (
                <label key={k}>
                  {name}
                  <input
                    type="number"
                    value={fields[k]}
                    required
                    min={min}
                    max={max}
                    placeholder={min + '–' + max}
                    step={1}
                    onChange={(e) => setFields({ ...fields, [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={fields.study}
                onChange={(e) => setFields({ ...fields, study: e.target.checked })}
              />
              另带一间书房
            </label>
            <p className="notice">
              会新建一张矩形平面图。尺寸按外包计算，与套内面积、建筑面积不同。
              {aiName ? '使用 AI 时只发送已核对的参数。' : ''}
            </p>
            <div className="buttons">
              <button className={aiName ? 'outline' : 'primary'} type="submit" value="free">
                免费生成
              </button>
              {aiName && (
                <button className="primary" type="submit" value="ai">
                  用 {aiName} 生成
                </button>
              )}
            </div>
          </form>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
