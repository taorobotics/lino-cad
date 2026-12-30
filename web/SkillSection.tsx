import { useEffect, useRef, useState } from 'react'
import { Box, Check, Copy, Github } from 'lucide-react'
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
  const prompts = [
    {
      title: t('安装 Skill', '安裝 Skill', 'Install the skill', 'スキルをインストール'),
      text: t(
        `请为当前 AI 助手安装 lino-cad Skill。
${url}
根据当前环境选择安装方式，保留已有的本地修改。
安装后用一个示例验证，告诉我结果。若无法完成，请说明原因。`,
        `請為目前的 AI 助理安裝 lino-cad Skill。
${url}
依照目前的環境選擇安裝方式，保留既有的本機修改。
安裝後用一個範例驗證，告訴我結果。若無法完成，請說明原因。`,
        `Install the lino-cad Skill for this AI assistant.
${url}
Use the method that fits this environment and preserve local edits.
Test it with one example. Report the result or explain what prevented setup.`,
        `この AI アシスタントに lino-cad スキルをインストールしてください。
${url}
現在の環境に合う方法を選び、ローカルの変更は残してください。
例を 1 つ実行して結果を教えてください。できない場合は理由を説明してください。`,
      ),
    },
    {
      title: t('画三室户型', '繪製三房格局', 'Draw a three-bedroom home', '寝室 3 室の間取りを描く'),
      text: t(
        '请用 Lino CAD Skill 画一套开间 12 米、进深 9 米的三室一厅两卫户型，给我带尺寸标注的 DXF、可编辑的工程 JSON 和离线 3D 预览。',
        '請用 Lino CAD Skill 畫一套面寬 12 公尺、進深 9 公尺的三房一廳兩衛格局，提供含尺寸標註的 DXF、可編輯的專案 JSON 和離線 3D 預覽。',
        'Use Lino CAD Skill to draw a home 12 m wide and 9 m deep with three bedrooms, a living room and two bathrooms. Include a dimensioned DXF, editable project JSON and an offline 3D preview.',
        'Lino CAD Skill で間口 12 m、奥行き 9 m、寝室 3 室、リビング 1 室、浴室 2 室の間取りを描いてください。寸法付き DXF、再編集用のプロジェクト JSON、オフラインで見られる 3D プレビューを出力してください。',
      ),
    },
    {
      title: t('对比两种布局', '比較兩種格局', 'Compare two layouts', '2 つの間取りを比較する'),
      text: t(
        '请用 Lino CAD Skill 为开间 11.2 米、进深 8 米的住宅画两套方案。一套两卧带独立书房，另一套三卧，两套均为一厅一卫。分别导出平面图，比较各房间的估算面积。',
        '請用 Lino CAD Skill 為面寬 11.2 公尺、進深 8 公尺的住宅畫兩套方案。一套兩房加獨立書房，另一套三房，兩套均為一廳一衛。分別匯出平面圖，並比較各房間的估算面積。',
        'Use Lino CAD Skill to draw two layouts for an 11.2 m by 8 m home. Use two bedrooms and a separate study in the first plan and three bedrooms in the second. Include one living room and one bathroom in each. Export both plans and compare estimated room areas.',
        'Lino CAD Skill で間口 11.2 m、奥行き 8 m の住宅を 2 案描いてください。1 案は寝室 2 室と独立した書斎、もう 1 案は寝室 3 室にし、どちらにもリビングと浴室を 1 室ずつ設けてください。両方の平面図を出力し、各室の概算面積を比較してください。',
      ),
    },
    {
      title: t('移动主卧门', '移動主臥房門', 'Move the bedroom door', '主寝室のドアを移動する'),
      text: t(
        '请用 Lino CAD Skill 打开我附上的参数工程 JSON，把主卧门向右移 20 厘米，保持门宽不变。保留原文件，另存修改后的工程和图纸。',
        '請用 Lino CAD Skill 開啟我附上的參數專案 JSON，將主臥房門向右移 20 公分，保持門寬不變。保留原檔，另存修改後的專案和圖面。',
        'Use Lino CAD Skill to open my attached parametric project JSON. Move the main bedroom door 20 cm to the right without changing its width. Keep the original and save the updated project and drawings separately.',
        'Lino CAD Skill で添付のパラメトリックプロジェクト JSON を開き、主寝室のドア幅を変えずに、位置を右へ 20 cm 移動してください。元のファイルは残し、変更後のプロジェクトと図面を別に保存してください。',
      ),
    },
  ]

  return (
    <section className="wrap content skill" id="skill" aria-labelledby="skill-title">
      <div className="skill-heading">
        <h2 id="skill-title">Lino CAD Skill</h2>
        <div className="skill-links">
          <a href={import.meta.env.BASE_URL + 'downloads/lino-cad-preview.html'} target="_blank" rel="noreferrer">
            <Box />{t('查看 3D 效果','查看 3D 效果','View 3D result','3D で見る')}
          </a>
          <a href={url} target="_blank" rel="noreferrer"><Github />GitHub</a>
        </div>
      </div>
      <p className="muted">{t(
        'AI 助手需要能访问链接、安装 Skill 并运行 Python 3.10 或更高版本。支持单层矩形户型，本地绘图无需另配模型 API 密钥。',
        'AI 助理需能開啟連結、安裝 Skill 並執行 Python 3.10 或更新版本。支援單層矩形格局，本機繪圖無須另設模型 API 金鑰。',
        'Your AI assistant needs to open links, install skills and run Python 3.10 or later. Draft single-story rectangular floor plans locally without an extra model API key.',
        'リンクを開き、スキルをインストールし、Python 3.10 以降を実行できる AI アシスタントが必要です。平屋の長方形の間取りをローカルで作図できます。追加のモデル API キーは不要です。',
      )}</p>
      <p className="muted">{t(
        '安装后任选一条绘图提示词，复制给 AI 助手。修改门位时请附上自己的 Lino CAD 参数工程 JSON。',
        '安裝後任選一則繪圖提示詞，複製給 AI 助理。調整門位時請附上自己的 Lino CAD 參數專案 JSON。',
        'After installation, copy any one drawing prompt into your AI assistant. For a door edit, attach your own Lino CAD parametric project JSON.',
        'インストール後、好きな作図プロンプトを 1 つ選んで AI アシスタントに送ります。ドアを移動する場合は、ご自身の Lino CAD パラメトリックプロジェクトの JSON を添付してください。',
      )}</p>
      <ol className="skill-prompts">
        {prompts.map(prompt => <Prompt key={prompt.title} {...prompt} />)}
      </ol>
    </section>
  )
}
