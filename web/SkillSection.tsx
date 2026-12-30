import { useEffect, useRef, useState } from 'react'
import { Box, Check, Copy, FileArchive, Github, Plus } from 'lucide-react'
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

function withCode(text: string) {
  return text.split('`').map((piece, i) => i % 2 ? <code key={i}>{piece}</code> : piece)
}

function Platform({ title, href, children }: { title: string; href: string; children: string }) {
  return (
    <details name="skill-platform">
      <summary>{title}<Plus size={17} aria-hidden="true" /></summary>
      <p>{withCode(children)} <a href={href} target="_blank" rel="noreferrer">
        {t('官方文档','官方文件','Official guide','公式ガイド')}
      </a></p>
    </details>
  )
}

export default function SkillSection({ repository }: { repository: string }) {
  const url = repository + '/tree/main/skills/lino-cad'
  const install = t(
    '请从以下地址安装 lino-cad Skill。按当前 AI 助手支持的方式安装，按需在独立环境中安装依赖，并验证能否使用。若已有同名 Skill，请先告知我，不要覆盖。',
    '請從以下網址安裝 lino-cad Skill。依目前 AI 助理支援的方式安裝，視需要在獨立環境中安裝相依套件，並確認能否使用。若已有同名 Skill，請先告知我，不要覆寫。',
    'Install the lino-cad Skill from the link below using the method supported by this AI assistant. Install any required dependencies in an isolated environment and verify that the skill works. If a skill with the same name exists, let me know before overwriting it.',
    '以下のリンクから lino-cad Skill を、この AI アシスタントに対応した方法でインストールしてください。必要な依存パッケージは専用の環境にインストールし、動作を確認してください。同名のスキルがある場合は上書きせず、先に知らせてください。',
  ) + '\n' + url
  const example = t(
    '请用 Lino CAD Skill 画一套开间 12 米、进深 9 米的三室一厅两卫户型。',
    '請用 Lino CAD Skill 畫一套面寬 12 公尺、進深 9 公尺的三房一廳兩衛格局。',
    'Use Lino CAD Skill to draw a floor plan 12 m wide and 9 m deep with three bedrooms, a living room and two bathrooms.',
    'Lino CAD Skill を使って、間口 12 m、奥行き 9 m で、寝室 3 室、リビング 1 室、浴室 2 室の間取りを描いてください。',
  )
  return (
    <section className="wrap content skill" id="skill" aria-labelledby="skill-title">
      <div>
        <h2 id="skill-title">Lino CAD Skill</h2>
        <p className="muted">{t(
          '用文字绘制单层矩形户型。AI 助手需能访问链接、安装 Skill 并运行 Python 3.10 或更高版本。绘图无需另配模型 API 密钥。',
          '用文字繪製單層矩形格局。AI 助理需能開啟連結、安裝 Skill 並執行 Python 3.10 或更新版本。繪圖無須另設模型 API 金鑰。',
          'Describe a single-story rectangular floor plan to an AI assistant that can open links, install skills and run Python 3.10 or later. Local drafting needs no extra model API key.',
          '平屋の長方形の間取りを文章から作図できます。リンクを開き、スキルをインストールし、Python 3.10 以降を実行できる AI アシスタントが必要です。作図用の API キーは不要です。',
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
        <Prompt key={install} title={t('安装 Skill','安裝 Skill','Install the skill','スキルをインストール')} text={install} />
        <Prompt key={example} title={t('试用 Skill','試用 Skill','Try the skill','スキルを試す')} text={example} />
      </ol>
      <div className="skill-manual">
        <h3 id="skill-manual-title">{t('按平台手动安装','依平台手動安裝','Manual installation by platform','プラットフォーム別の手動インストール')}</h3>
        <p>{withCode(t(
          '助手无法自动安装时，下载 Skill ZIP，展开对应平台的步骤。解压后保留含 `SKILL.md` 的整个 `lino-cad/` 文件夹。',
          '若助理無法自動安裝，請下載 Skill ZIP，展開對應平台的步驟。解壓縮後保留含有 `SKILL.md` 的完整 `lino-cad/` 資料夾。',
          'If the assistant cannot install the skill, download the Skill ZIP and expand your platform below. When unzipping, keep the entire `lino-cad/` folder containing `SKILL.md`.',
          '自動でインストールできない場合は Skill ZIP をダウンロードし、利用するツールの手順を開いてください。展開時は `SKILL.md` を含む `lino-cad/` フォルダを丸ごと残します。',
        ))}</p>
        <p>{withCode(t(
          '在助手使用的 Python 虚拟环境中，进入技能目录，运行 `python -m pip install -r requirements.txt` 安装依赖，然后在新对话里试用。',
          '在助理使用的 Python 虛擬環境中，進入技能目錄，執行 `python -m pip install -r requirements.txt` 安裝相依套件，再開啟新對話試用。',
          'In the Python virtual environment used by the assistant, run `python -m pip install -r requirements.txt` from the installed skill folder. Try the second prompt in a new chat.',
          'アシスタントが使用する Python 仮想環境でスキルのフォルダに移動し、`python -m pip install -r requirements.txt` を実行します。新しいチャットで 2 番目のプロンプトを試してください。',
        ))}</p>
      </div>
      <div className="skill-guides" role="group" aria-labelledby="skill-manual-title">
          <Platform title="Codex" href="https://developers.openai.com/codex/skills/">
            {t(
              '将 `lino-cad/` 放进 `~/.agents/skills/`。在 Codex CLI 或 IDE 扩展中输入 `$lino-cad` 并描述户型。',
              '將 `lino-cad/` 放入 `~/.agents/skills/`。在 Codex CLI 或 IDE 擴充套件輸入 `$lino-cad` 並描述格局。',
              'Copy `lino-cad/` into `~/.agents/skills/`. In the Codex CLI or IDE extension, type `$lino-cad` followed by your floor plan request.',
              '`lino-cad/` を `~/.agents/skills/` にコピーし、Codex CLI または IDE 拡張機能で `$lino-cad` に続けて間取りの要望を入力します。',
            )}
          </Platform>
          <Platform title="ChatGPT" href="https://help.openai.com/en/articles/20001066-skills-in-chatgpt">
            {t(
              '若工作区允许上传，在 Skills 中选择 Add，再选 Upload from your computer，按提示上传技能包。运行时还需工作区支持 Python 和所需依赖。',
              '若工作區允許上傳，在 Skills 中選擇 Add，再選 Upload from your computer，依提示上傳技能包。執行時還需工作區支援 Python 和所需的相依套件。',
              'If your workspace allows uploads, open Skills, select Add, then Upload from your computer and follow the prompts. Your workspace must also support Python and the required packages.',
              'ワークスペースでアップロードが許可されている場合は、Skills で Add、Upload from your computer の順に選び、案内に従ってパッケージをアップロードします。実行には Python と必要なパッケージが使える環境が必要です。',
            )}
          </Platform>
          <Platform title="Claude Code" href="https://code.claude.com/docs/en/skills">
            {t(
              '将 `lino-cad/` 放进 `~/.claude/skills/`。输入 `/lino-cad` 并描述户型。',
              '將 `lino-cad/` 放入 `~/.claude/skills/`。輸入 `/lino-cad` 並描述格局。',
              'Copy `lino-cad/` into `~/.claude/skills/`. Type `/lino-cad` followed by your floor plan request.',
              '`lino-cad/` を `~/.claude/skills/` にコピーし、`/lino-cad` に続けて間取りの要望を入力します。',
            )}
          </Platform>
          <Platform title="Cursor" href="https://cursor.com/docs/context/skills">
            {t(
              '将 `lino-cad/` 放进项目的 `.cursor/skills/`。在该项目的 Agent 对话里发送试用提示词。',
              '將 `lino-cad/` 放入專案的 `.cursor/skills/`。在該專案的 Agent 對話傳送試用提示詞。',
              'Copy `lino-cad/` into `.cursor/skills/` in your project. Send the sample prompt in an Agent chat for that project.',
              'プロジェクトの `.cursor/skills/` に `lino-cad/` をコピーし、そのプロジェクトの Agent チャットで作図のプロンプトを送信します。',
            )}
          </Platform>
          <Platform title="Google Antigravity" href="https://antigravity.google/docs/skills/">
            {t(
              '将 `lino-cad/` 放进工作区根目录的 `.agents/skills/`。在该工作区输入 `/lino-cad` 并描述户型。',
              '將 `lino-cad/` 放入工作區根目錄的 `.agents/skills/`。在該工作區輸入 `/lino-cad` 並描述格局。',
              'Copy `lino-cad/` into `.agents/skills/` at the workspace root. In that workspace, type `/lino-cad` followed by your floor plan request.',
              'ワークスペース直下の `.agents/skills/` に `lino-cad/` をコピーし、同じワークスペースで `/lino-cad` に続けて間取りの要望を入力します。',
            )}
          </Platform>
          <Platform title={t('腾讯 WorkBuddy','騰訊 WorkBuddy','Tencent WorkBuddy','Tencent WorkBuddy')} href="https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Skills-Market">
            {t(
              '在「技能」中选择「添加技能」，点击「上传技能」，按提示选择本地技能包。在「已安装」中确认 `lino-cad` 已启用。',
              '在「技能」中選擇「新增技能」，點選「上傳技能」，依提示選取本機技能包。在「已安裝」中確認 `lino-cad` 已啟用。',
              'In Skills, select Add skill and then Upload skill. Choose the local skill package and confirm that `lino-cad` is enabled under Installed.',
              '「技能」で「添加技能」を選び、「上传技能」から手元のスキルパッケージを読み込みます。「已安装」で `lino-cad` が有効になっていることを確認します。',
            )}
          </Platform>
      </div>
    </section>
  )
}
