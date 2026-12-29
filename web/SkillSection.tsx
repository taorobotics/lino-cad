import { useEffect, useRef, useState } from 'react'
import { Box, Check, Copy, FileArchive, Github } from 'lucide-react'
import { t } from './i18n'

function Prompt({ title, text }: { title: string; text: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  const content = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (status !== 'copied') return
    const timer = window.setTimeout(() => setStatus('idle'), 2200)
    return () => window.clearTimeout(timer)
  }, [status])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setStatus('copied')
    } catch {
      if (content.current) window.getSelection()?.selectAllChildren(content.current)
      setStatus('manual')
    }
  }

  return (
    <li>
      <div className="skill-step">
        <h3>{title}</h3>
        <button type="button" onClick={copy} aria-live="polite">
          {status === 'copied' ? <Check /> : <Copy />}
          {status === 'copied' ? t('已复制','已複製','Copied','コピー済み')
            : status === 'manual' ? t('请手动复制','請手動複製','Copy manually','手動でコピー')
            : t('复制','複製','Copy','コピー')}
        </button>
      </div>
      <p ref={content}>{text}</p>
    </li>
  )
}

export default function SkillSection({ repository }: { repository: string }) {
  const url = repository + '/tree/main/skills/lino-cad'
  const install = t(
    `请用 $skill-installer 从 ${url} 安装 lino-cad，并在独立的 Python 环境中安装该 Skill 的 requirements.txt。若已安装同名 Skill，请先告知我。`,
    `請用 $skill-installer 從 ${url} 安裝 lino-cad，並在獨立的 Python 環境中安裝該 Skill 的 requirements.txt。若已安裝同名 Skill，請先告知我。`,
    `Use $skill-installer to install lino-cad from ${url}. Install the dependencies from the Skill’s requirements.txt in a dedicated Python environment. If a Skill with the same name is already installed, let me know first.`,
    `$skill-installer で ${url} から lino-cad をインストールし、専用の Python 環境でこの Skill の requirements.txt にある依存パッケージをインストールしてください。同名の Skill がある場合は先に知らせてください。`,
  )
  const example = t(
    '请用 $lino-cad 画一套开间 12 米、进深 9 米的三室一厅两卫户型。',
    '請用 $lino-cad 畫一個面寬 12 公尺、進深 9 公尺的三房一廳兩衛格局。',
    'Use $lino-cad to draw a floor plan 12 m wide and 9 m deep with three bedrooms, a living room and two bathrooms.',
    '$lino-cad で間口 12 m、奥行き 9 m、寝室 3 室、リビング 1 室、浴室 2 室の間取り図を描いてください。',
  )
  return (
    <section className="wrap content skill" id="skill" aria-labelledby="skill-title">
      <div>
        <h2 id="skill-title">Lino CAD Skill</h2>
        <p className="muted">{t(
          '在 Codex 里用文字画户型。本地绘图需要 Python 3.10+，无需另配模型 API 密钥。',
          '在 Codex 裡用文字畫格局。本機繪圖需要 Python 3.10+，無須另設模型 API 金鑰。',
          'Draw floor plans from a brief in Codex. Local drafting requires Python 3.10+ and no extra model API key.',
          'Codex で間取りを伝えると、Python 3.10 以上でローカル作図できます。追加のモデル API キーは不要です。',
        )}</p>
        <p className="muted">{t(
          '导出带标注的分层 DXF、可继续编辑的 JSON 工程、SVG 和 PNG 平面图、可旋转的离线 HTML 预览及设计说明。',
          '匯出含標註的分層 DXF、可繼續編輯的 JSON 專案、SVG 和 PNG 平面圖、可旋轉的離線 HTML 預覽及設計說明。',
          'Get a layered DXF with dimensions, an editable JSON project, SVG and PNG plans, a rotatable offline HTML preview and design notes.',
          '寸法付きのレイヤー別 DXF、再編集用 JSON、SVG と PNG の平面図、オフラインで回転できる HTML プレビューと設計メモを出力します。',
        )}</p>
        <div className="skill-links">
          <a className="outline" href={import.meta.env.BASE_URL + 'downloads/lino-cad-skill.zip'} download>
            <FileArchive />{t('下载 Skill ZIP','下載 Skill ZIP','Download Skill ZIP','Skill ZIP を入手')}
          </a>
          <a href={import.meta.env.BASE_URL + 'downloads/lino-cad-preview.html'} target="_blank" rel="noreferrer">
            <Box />{t('查看 3D 效果','查看 3D 效果','View 3D result','3D で見る')}
          </a>
          <a href={url} target="_blank" rel="noreferrer"><Github />GitHub</a>
        </div>
      </div>
      <ol className="skill-prompts">
        <Prompt key={install} title={t('发给 Codex 安装','傳給 Codex 安裝','Send to Codex to install','Codex に送ってインストール')} text={install} />
        <Prompt key={example} title={t('在新对话里画图','在新對話中繪圖','Draw in a new chat','新しいチャットで作図')} text={example} />
      </ol>
    </section>
  )
}
