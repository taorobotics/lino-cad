import { useState } from 'react'
import { ArrowUpRight, FileUp, FileCheck2, ArrowRight } from 'lucide-react'
import { api, errorText, type Layout } from './core'
import { Dialog } from './shared'
import Trace from './Trace'
import { label, t } from './i18n'
import { traceMessage } from './traceLabels'
import './dialog-locales.css'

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
    title: () => t('九樾广场 B 户型', '九樾廣場 B 戶型', 'Jiuyue Plaza · Type B', '九樾広場 B タイプ'),
    label: () =>
      t('两室一厅一卫', '兩房一廳一衛', '2 bedrooms, 1 living room, 1 bath', '寝室 2・リビング 1・浴室 1'),
    width: 9400,
    depth: 7100,
    bedrooms: 2,
    page: 11,
    note: () =>
      t(
        '按图示尺寸链换算。矩形重排会忽略阳台、外挑和凹角。',
        '按圖示尺寸鏈換算。矩形重排會省略陽台、外挑與凹角。',
        'The dimensions come from the drawing’s dimension chains. The rectangular layout omits balconies, projections and recesses.',
        '図面の寸法列から換算しています。長方形に再配置するため、バルコニーや張り出し、入隅は省略されます。',
      ),
  },
  {
    title: () => t('九樾广场 C 户型', '九樾廣場 C 戶型', 'Jiuyue Plaza · Type C', '九樾広場 C タイプ'),
    label: () =>
      t(
        '三室两厅一卫',
        '三房兩廳一衛',
        '3 bedrooms, living and dining rooms, 1 bath',
        '寝室 3・リビング・ダイニング・浴室 1',
      ),
    width: 9200,
    depth: 8600,
    bedrooms: 3,
    page: 12,
    note: () =>
      t(
        '原图为三室两厅一卫。当前模板会合并客餐厅，忽略外挑和凹角。',
        '原圖為三房兩廳一衛。目前範本會合併客餐廳，省略外挑與凹角。',
        'The original has three bedrooms, separate living and dining rooms and one bath. This template combines living and dining, omitting projections and recesses.',
        '原図は寝室 3 室、リビング、ダイニング、浴室 1 室です。このテンプレートではリビングとダイニングを一体化し、張り出しと入隅を省略します。',
      ),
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
      if (!file.size || file.size > 24 * 1024 * 1024) return warn('图片和 PDF 请控制在 24 MiB 以内。')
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
  const title = base?.sample?.title() ?? base?.name ?? ''
  function generate(ai: boolean) {
    const values = {
      width: +fields.width,
      depth: +fields.depth,
      bedrooms: +fields.bedrooms,
      bathrooms: +fields.bathrooms,
      study: fields.study,
    }
    run(values, title + t(' · 重排', ' · 重排', ' · New layout', ' · 再配置'), ai)
  }
  if (scan) return <Trace file={scan} close={() => setScan(undefined)} aiName={aiName} />
  return (
    <Dialog
      title={
        base
          ? t('核对参考尺寸', '核對參考尺寸', 'Review dimensions', '寸法を確認')
          : t('参考图起稿', '參考圖起稿', 'Start from a plan', '図面から作成')
      }
      close={close}
    >
      <div className="reference">
        {!base ? (
          <>
            <p>
              {t(
                '按原图提取墙体、门扇和窗线。选好 PDF 页码或框选图片后，可并排核对、叠图检查并导出 CAD。',
                '從原圖擷取牆體、門扇與窗線。選好 PDF 頁碼或框選圖片後，可並排核對、疊圖檢查並匯出 CAD。',
                'Trace walls, doors and windows. Choose a PDF page or crop an image, then compare the two plans side by side or as an overlay before exporting to CAD.',
                '原図から壁、ドア、窓を抽出します。PDF のページを選ぶか画像の範囲を指定し、並べて比較したり重ねて確認したりしてから CAD に書き出せます。',
              )}
            </p>
            <label className="upload">
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.dxf"
                disabled={busy}
                aria-label={t(
                  '上传户型图片、PDF 或 DXF',
                  '上傳平面圖圖片、PDF 或 DXF',
                  'Upload a floor plan image, PDF or DXF',
                  '間取りの画像、PDF、DXF をアップロード',
                )}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) importDrawing(file)
                  e.target.value = ''
                }}
              />
              <FileUp />
              <strong>
                {busy
                  ? t(
                      '正在提取图纸参数…',
                      '正在擷取圖面參數…',
                      'Reading plan details…',
                      '図面情報を読み込み中…',
                    )
                  : t(
                      '选择或拖入户型图',
                      '選擇或拖入平面圖',
                      'Choose or drop a floor plan',
                      '間取り図を選択またはドロップ',
                    )}
              </strong>
              <span>
                {t(
                  'PDF、PNG、JPG、WebP ≤ 24 MiB',
                  'PDF、PNG、JPG、WebP ≤ 24 MiB',
                  'PDF, PNG, JPG, WebP ≤ 24 MiB',
                  'PDF、PNG、JPG、WebP は 24 MiB まで',
                )}
              </span>
              <span>
                {t(
                  '文本 DXF ≤ 4 MiB · 仅提取尺寸重排',
                  '文字 DXF ≤ 4 MiB · 僅擷取尺寸重排',
                  'Text DXF ≤ 4 MiB · Dimensions for a new layout only',
                  'テキスト DXF は 4 MiB まで・寸法を抽出して再配置',
                )}
              </span>
            </label>
            <p className="notice">
              {import.meta.env.MODE === 'pages'
                ? t(
                    '文件在浏览器内处理。',
                    '檔案在瀏覽器內處理。',
                    'Files are processed in your browser. ',
                    'ファイルはブラウザ内で処理します。',
                  )
                : t(
                    '本站处理文件后不保存原件。',
                    '本站處理檔案後不保留原檔。',
                    'This site does not keep your file after processing. ',
                    '処理後に元ファイルは保存されません。',
                  )}
              {aiName
                ? t(
                    '选择 AI 还原时会向模型发送框选区域。',
                    '選擇 AI 還原時會將框選區域傳送給模型。',
                    'AI tracing sends the selected area to the model.',
                    'AI トレースを選ぶと、選択範囲がモデルに送信されます。',
                  )
                : t(
                    '如需 AI 分层，请先接入支持看图的 API 并选择 AI 模式。',
                    '如需 AI 分層，請先連接支援圖片的 API 並選擇 AI 模式。',
                    'To classify layers with AI, connect a vision API and select AI mode.',
                    'AI でレイヤーを分類するには、画像対応の API を接続して AI モードを選んでください。',
                  )}
            </p>
            <a className="ref-link" href={source + '#page=11'} target="_blank" rel="noreferrer">
              {t(
                '下载九樾广场原图 · 上传 PDF 后选第 11 或 12 页',
                '下載九樾廣場原圖 · 上傳 PDF 後選第 11 或 12 頁',
                'Download the Jiuyue Plaza PDF. Upload it and select page 11 or 12.',
                '九樾広場の PDF をダウンロードし、アップロード後に 11 または 12 ページを選択',
              )}{' '}
              <ArrowUpRight />
            </a>
            <h4>
              {t('按尺寸重新布局', '依尺寸重新配置', 'Create a new layout', '寸法から再配置')}{' '}
              <small>
                {t(
                  '下方示例仅使用宽深和房数',
                  '以下範例僅使用寬度、進深與房間數',
                  'Examples use only width, depth and room counts',
                  '例では間口・奥行き・部屋数のみを使用',
                )}
              </small>
            </h4>
            <div className="study-list">
              {studies.map((s) => (
                <button key={s.page} onClick={() => open({ name: s.title(), sample: s })} disabled={busy}>
                  <span>
                    {s.title()}
                    <small>
                      {s.label()}　{s.width} × {s.depth} mm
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
              <strong>{title}</strong>
              <button type="button" onClick={() => setBase(undefined)}>
                {t('更换参考图', '更換參考圖', 'Change plan', '図面を変更')}
              </button>
            </div>
            {base.report && (
              <>
                <p>
                  {t(
                    `${base.report.entities} 图元　${base.report.dimensions} 标注　单位 `,
                    `${base.report.entities} 圖元　${base.report.dimensions} 標註　單位 `,
                    `Entities · ${base.report.entities}　Dimensions · ${base.report.dimensions}　Units · `,
                    `図形 ${base.report.entities} 件　寸法 ${base.report.dimensions} 件　単位 `,
                  )}
                  {base.report.units === 'unknown' ? t('未知', '未知', 'Unknown', '不明') : base.report.units}
                </p>
                <p className="notice">{traceMessage(base.report.basis)}</p>
                {!!base.report.labels.length && (
                  <p>
                    {t('已读房名　', '已讀取房名　', 'Room labels · ', '部屋名　 ')}
                    {base.report.labels.map(label).join(' · ')}
                  </p>
                )}
                {base.report.warnings.map((w) => (
                  <p className="ref-tip" key={w}>
                    {traceMessage(w)}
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
                  {t(
                    `深圳市住建局 · 售房说明书第 ${base.sample.page} 页`,
                    `深圳市住建局 · 售房說明書第 ${base.sample.page} 頁`,
                    `Shenzhen Housing Bureau · Sales brochure, p. ${base.sample.page}`,
                    `深圳市住宅建設局 · 販売資料 ${base.sample.page} ページ`,
                  )}{' '}
                  <ArrowUpRight />
                </a>
                <p>
                  {t(
                    '按公开图纸人工录入参考尺寸。',
                    '依公開圖面手動輸入參考尺寸。',
                    'Dimensions were entered by hand from the published plan. ',
                    '公開図面から寸法を手入力しています。',
                  )}
                  {base.sample.note()}
                </p>
              </>
            )}
            <div className="pair">
              {(
                [
                  ['width', t('开间 · mm', '開間 · mm', 'Width · mm', '間口 · mm'), 6500, 24000],
                  ['depth', t('进深 · mm', '進深 · mm', 'Depth · mm', '奥行き · mm'), 5600, 18000],
                  ['bedrooms', t('卧室', '臥室', 'Bedrooms', '寝室'), 1, 3],
                  ['bathrooms', t('卫生间', '衛浴', 'Bathrooms', '浴室'), 1, 2],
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
              {t('另带一间书房', '另設一間書房', 'Add a study', '書斎を追加')}
            </label>
            <p className="notice">
              {t(
                '会新建一张矩形平面图。尺寸按外包计算，与套内面积、建筑面积不同。',
                '會建立一張矩形平面圖。尺寸按外緣計算，與室內面積、建築面積不同。',
                'This creates a rectangular plan from the outer dimensions. Its footprint may differ from the usable or gross floor area.',
                '外形寸法から長方形の平面図を新規作成します。面積は専有面積や建築面積とは異なります。',
              )}
              {aiName
                ? t(
                    '使用 AI 时只发送已核对的参数。',
                    '使用 AI 時僅傳送已核對的參數。',
                    ' AI receives only the parameters you confirm.',
                    'AI には確認した値だけを送信します。',
                  )
                : ''}
            </p>
            <div className="buttons">
              <button className={aiName ? 'outline' : 'primary'} type="submit" value="free">
                {t('免费生成', '免費產生', 'Generate for free', '無料で作成')}
              </button>
              {aiName && (
                <button className="primary" type="submit" value="ai">
                  {t(`用 ${aiName} 生成`, `用 ${aiName} 產生`, `Generate with ${aiName}`, `${aiName} で作成`)}
                </button>
              )}
            </div>
          </form>
        )}
        {error && (
          <p className="error" role="alert">
            {traceMessage(error)}
          </p>
        )}
      </div>
    </Dialog>
  )
}
