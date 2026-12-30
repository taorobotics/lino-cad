<h1 align="center"><img src="public/logo.svg" width="36" alt=""> &nbsp;Lino CAD</h1>

<p align="center"><strong>简体中文</strong> &ensp;·&ensp; <a href="i18n/README.zh-Hant.md" lang="zh-Hant">繁體中文</a> &ensp;·&ensp; <a href="i18n/README.en.md" lang="en">English</a> &ensp;·&ensp; <a href="i18n/README.ja.md" lang="ja">日本語</a></p>

<p align="center">
  <strong>用一句话起草户型，或从图片和 PDF 提取墙线、门窗。</strong><br>
  在平面图和 3D 模型中同步改图，导出带尺寸标注的 DXF。无需注册，AI 接入可选。
</p>

<p align="center">
  <a href="https://cad.quizwink.com/?lang=zh"><img src=".github/readme/open-zh.svg" width="164" alt="打开在线版"></a> &nbsp;
  <a href="https://cad.quizwink.com/?lang=zh#studio"><img src=".github/readme/studio-zh.svg" width="164" alt="进入工作台"></a>
</p>

<p align="center">
  <a href="#skill"><strong>安装 Skill</strong></a>
  &ensp;·&ensp; <a href="https://github.com/taorobotics/lino-cad/archive/refs/heads/main.zip">下载源码</a>
  &ensp;·&ensp; <a href=".github/readme/home-zh.png">简体中文首页截图</a>
  &ensp;·&ensp; <a href="docs/v3/CASES.md">三组 DXF 实例</a>
  &ensp;·&ensp; <a href="LICENSE">MIT</a>
</p>

<p align="center">
  <a href="https://cad.quizwink.com/?lang=zh"><img src=".github/readme/house-build.gif" width="900" alt="Lino CAD 建造动画，平面户型图逐步变成 3D 房屋模型"></a>
</p>

## 目录

1. [用 Lino CAD Skill 画户型图](#skill)
2. [快速上手 · 移动一扇门](#start)
3. [工作台演示](#demos)
   1. [B 户型 · 用 AI 旋转沙发](#demo-ai)
   2. [C 户型 · 用鼠标拖动床](#demo-drag)
4. [赞助商](#sponsor)
5. [从图片或 PDF 进入三维工作台](#trace)
6. [调整还原户型的家具](#furniture)
7. [用参考尺寸新建参数户型](#dimensions)
8. [导出格式和支持范围](#export)
9. [接入自己的 API](#api)
10. [部署与本机启动](#deploy)
    1. [Docker](#deploy-docker)
    2. [Windows](#deploy-windows)
    3. [macOS 与 Linux](#deploy-unix)
    4. [构建静态网站](#deploy-static)
11. [测试和打包](#testing)
12. [联系与关注](#contact)
13. [打赏支持](#support)

<a name="skill"></a>

## 用 Lino CAD Skill 画户型图

用文字绘制单层矩形户型。AI 助手需能访问链接、安装 Skill 并运行 Python 3.10 或更高版本。绘图无需另配模型 API 密钥。

**01　安装 Skill**

```text
请从以下地址安装 lino-cad Skill。按当前 AI 助手支持的方式安装，按需在独立环境中安装依赖，并验证能否使用。若已有同名 Skill，请先告知我，不要覆盖。
https://github.com/taorobotics/lino-cad/tree/main/skills/lino-cad
```

**02　试用 Skill**

```text
请用 Lino CAD Skill 画一套开间 12 米、进深 9 米的三室一厅两卫户型。
```

### 按平台手动安装

助手无法自动安装时，下载 [Skill ZIP](https://cad.quizwink.com/downloads/lino-cad-skill.zip)，展开对应平台的步骤。解压后保留含 `SKILL.md` 的整个 `lino-cad/` 文件夹。

在助手使用的 Python 虚拟环境中，进入技能目录，运行 `python -m pip install -r requirements.txt` 安装依赖，然后在新对话里试用。

<details>
<summary><strong>Codex</strong></summary>

将 `lino-cad/` 放进 `~/.agents/skills/`。在 Codex CLI 或 IDE 扩展中输入 `$lino-cad` 并描述户型。 [官方文档](https://developers.openai.com/codex/skills/)

</details>

<details>
<summary><strong>ChatGPT</strong></summary>

若工作区允许上传，在 Skills 中选择 Add，再选 Upload from your computer，按提示上传技能包。运行时还需工作区支持 Python 和所需依赖。 [官方文档](https://help.openai.com/en/articles/20001066-skills-in-chatgpt)

</details>

<details>
<summary><strong>Claude Code</strong></summary>

将 `lino-cad/` 放进 `~/.claude/skills/`。输入 `/lino-cad` 并描述户型。 [官方文档](https://code.claude.com/docs/en/skills)

</details>

<details>
<summary><strong>Cursor</strong></summary>

将 `lino-cad/` 放进项目的 `.cursor/skills/`。在该项目的 Agent 对话里发送试用提示词。 [官方文档](https://cursor.com/docs/context/skills)

</details>

<details>
<summary><strong>Google Antigravity</strong></summary>

将 `lino-cad/` 放进工作区根目录的 `.agents/skills/`。在该工作区输入 `/lino-cad` 并描述户型。 [官方文档](https://antigravity.google/docs/skills/)

</details>

<details>
<summary><strong>腾讯 WorkBuddy</strong></summary>

在「技能」中选择「添加技能」，点击「上传技能」，按提示选择本地技能包。在「已安装」中确认 `lino-cad` 已启用。 [官方文档](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Skills-Market)

</details>

### 查看和修改图纸

**查看图纸**　打开离线 HTML 即可旋转查看户型。还可获得带原生尺寸标注的分层 DXF、SVG 和 PNG 平面图，以及 Markdown 设计说明。

**继续改图**　让 Skill 重新打开它生成的工程 JSON，即可移动门洞、调整门宽或修改房间名。若要从图片或 PDF 提取墙线，请使用[网页工作台](#trace)。

[官网说明](https://cad.quizwink.com/?lang=zh#skill)　·　[查看源码](https://github.com/taorobotics/lino-cad/tree/main/skills/lino-cad)　·　[下载 Skill ZIP](https://cad.quizwink.com/downloads/lino-cad-skill.zip)　·　[查看 3D 效果](https://cad.quizwink.com/downloads/lino-cad-preview.html)

<a name="start"></a>

## 先试一次移门

[打开工作台](https://cad.quizwink.com/?lang=zh#studio)，选择「规则模式」，新建一张空白图纸。复制第一句生成带书房的两居室。

```text
画一套开间 12 米、进深 8 米的两室一厅，带书房。
```

等平面图和 3D 模型出现后，再发送第二句。

```text
书房门向右移 200 毫米
```

按 <kbd>1</kbd>、<kbd>2</kbd>、<kbd>3</kbd> 切换原图、叠图和改后视图。核对门洞两侧的尺寸，再点「应用修改」。下载 DXF 可在 CAD 软件中继续绘制，下载工程 JSON 可在 Lino CAD 中重新打开。

**绘图免费，无需账号或密钥。** 参数绘图、规则指令、免费识别、三维预览、局部编辑和导出均可直接使用。选择 AI 模式时需接入自己的 API，模型服务商按用量计费。自行部署时需承担服务器与网络费用。

**语言与图纸。** 界面和内置示例支持简体中文、繁體中文、English 和日本語。规则模式的自由输入主要识别简体中文。切换界面语言会更新内置标签，工程保留原始名称，CAD 文件保留中文标注。

[GitHub Pages 在线版](https://cad.quizwink.com/?lang=zh)通过 Pyodide 在浏览器后台运行 Python 绘图引擎，使用 PDF.js 读取选定页面。首次绘图、识图和导出时会分批下载组件。规则绘图和免费识别在本机运行。工程保存在当前浏览器，换设备前请导出 JSON。

<a name="demos"></a>

## 工作台演示

两张原图都来自深圳市住房和建设局公开的[九樾广场售房说明书](https://zjj.sz.gov.cn/attachment/1/1212/1212601/10226254.pdf#page=11)。第 11 页是 B 户型，第 12 页是 C 户型。家具由 Lino CAD 添加，仅作示意。

<a name="demo-ai"></a>

### B 户型 · 用 AI 旋转沙发

这段动画回放了此前用 DeepSeek Flash 实测的结果。让沙发 F10 顺时针旋转 90°，在平面图和 3D 模型中预览新朝向，再点「应用修改」。

<p align="center"><img src=".github/readme/studio-ai-zh.gif" width="960" alt="九樾广场 B 户型，预览沙发 F10 顺时针旋转 90° 的效果并应用修改"></p>

<a name="demo-drag"></a>

### C 户型 · 用鼠标拖动床

用鼠标拖动床 F01，平面图和 3D 模型会实时同步。松开鼠标，核对新位置，再点「应用修改」。整个过程无需 AI。

<p align="center"><img src=".github/readme/studio-drag-zh.gif" width="960" alt="九樾广场 C 户型，拖动床 F01 时平面图与 3D 模型同步预览新位置"></p>

<a name="sponsor"></a>

## 赞助商

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="https://linoroute.com/"><img src="public/linoroute/linoroute-gateway.svg" width="520" alt="LinoRoute · API 中转站"></a>
      <h3><a href="https://linoroute.com/">API 中转站</a></h3>
      一个密钥接入 DeepSeek、GPT、Claude 等模型。<br>
      <sub>按调用量计费，可直接接入 Lino CAD，无需订阅会员。</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="https://shop.linoroute.com/"><img src="public/linoroute/linoroute-membership.svg" width="520" alt="LinoRoute · AI 会员代充"></a>
      <h3><a href="https://shop.linoroute.com/">AI 会员代充</a></h3>
      开通或续费 ChatGPT、Claude、Gemini 会员，在官网或 App 使用。<br>
      <sub>会员不含 API 额度。暂不支持在中国大陆购买或使用。</sub>
    </td>
  </tr>
  <tr>
    <td align="center"><a href="https://linoroute.com/"><img src=".github/readme/api-zh.svg" width="132" alt="查看接入方式"></a></td>
    <td align="center"><a href="https://shop.linoroute.com/"><img src=".github/readme/plans-zh.svg" width="132" alt="查看会员套餐"></a></td>
  </tr>
</table>

<p align="center"><sub>两项 LinoRoute 服务均由 Lino CAD 作者运营。免费绘图无需购买。</sub></p>

<a name="trace"></a>

## 从图片或 PDF 进入三维工作台

1. 点击「参考图」，上传 PDF、PNG、JPEG 或 WebP，最大 24 MiB。可试用 [深圳住建局售房说明书](https://zjj.sz.gov.cn/attachment/1/1212/1212601/10226254.pdf#page=11) 第 11 页 B 户型和第 12 页 C 户型。
2. 核对自动推荐的选框，保留房屋轮廓，排除说明和尺寸线。点击「在图上选两点」，点选底部总宽线的两个端点，B 输入 9400、C 输入 9200 毫米。直接填写框宽会把外挑和留白也计入比例。
3. 「免费识别」定位墙线、平行线、门扇和直角开门弧，按原位置矢量化。使用「AI 还原」需先接入支持图像输入的 API。该模式把带候选编号的选区 JPEG 和线组特征发给所选模型进行分层。无候选线组时不调用模型。上游可能计费。
4. 并排放大或切换叠图。遇到误分可点「修正分层」，选目标图层，点击矢量图的轮廓，必要时撤销。开门弧不参与重分层。导出 SVG 保留显示的图层，DXF 和几何 JSON 保留全部图层。未标定时 DXF 每单位代表一像素，标定后为毫米。
5. 完成比例标定后，点击「进入 3D 工作台」。三维视图按轮廓生成底板，依次建造墙体、窗框和门扇，并在合适的空间摆放家具。点选一扇门，沿墙移动。比如 D01 位于水平墙段且左侧有足够空间时，可输入「D01 向左移动 300 毫米」。用「原图」「叠图」「改后」核对两个视图，确认后点击「应用修改」。修改会同步到门宽标注、DXF 和工程 JSON。
6. 已有标定过的原图几何 JSON 时，可通过「我的图纸」直接导入。要保留修改后的门位，请导出工作台的工程 JSON。

建议使用清晰的单套正交户型。选区长边归一化到 1400 像素，细线、压缩噪声和低清晰度会影响精度。门按 90° 圆弧和门扇直线拟合，推拉门、斜开门等可能只保留轮廓。请复核空调百叶、栏杆和隔墙。图层统计按轮廓组和匹配门扇计数，不推断结构属性和实际窗户数量。三维采用剖切示意高度。可沿识别出的水平或竖直连续墙段移动平开门、修改门宽。几何限位不能判断墙体能否拆改。

<a name="furniture"></a>

## 调整还原户型的家具

「家具示意」按墙窗、门洞和可用空间自动布置，在平面图与三维模型中使用相同的位置和尺寸。点击三维工具栏中的「家具示意」或在二维「图层」菜单中切换，两个视图同时更新。也可以重播建造过程，查看家具入场。布置在本站计算，无需额外的 AI 请求。已保存的原图工程重新打开后也会生成示意。

家具、橱柜和洁具是布置建议，不能据此判定原图陈设或水电点位。空间不足或房间划分不明确时，可能有区域留空或用途误判。请核对门扇开启、过道和现场净尺寸。示意家具不写入还原图 DXF，原始图中的设备线仍会保留。工程 JSON 会保存门位、家具位置和朝向。首次打开旧版工程时自动补全家具清单。

- 在二维或三维中按住家具拖动，两个视图会一起预览。拖动按 10 毫米取整，松手后检查落点。按 Esc 取消拖动。三维空白区域可拖动旋转视角，按住 Shift 拖动平移。
- 点选家具后，可用左转、右转或调头按钮。也可以直接输入「把沙发顺时针旋转 90 度」「把选中的床向下移动 300 毫米」。图纸右、下为正方向，旋转视角不会改变图纸坐标。多张床请先点选，或用 F 编号指定。只说「换个方向」按顺时针 90° 处理。
- 橙色虚线代表原来的位置。点击「应用修改」提交，或「放弃」恢复。支持撤销、重做和版本回看。拖动和按钮操作无需调用模型。
- 每次调整一件家具，位置限于原房间。碰到墙窗、其他家具或开门区时，移动会被拒绝。旋转后如不能原地放下，会尝试就近避让并在预览中列出位移。地毯仅作装饰，餐桌椅作为一组。厨卫设备调整只作布局预览，未校验管线条件。

<a name="dimensions"></a>

## 用参考尺寸新建参数户型

要快速比较不同分间方案，可以只取原图尺寸和房间数量，重新生成矩形布局。想保留实际轮廓时，请使用上面的[原图还原](#trace)。

1. 点击「参考图」，选择九樾广场 C 户型。核对 9200 × 8600 毫米、三卧一卫。点击「免费生成」进入双视图。
2. 三维视图会依次生成墙体、窗框、家具和门扇。拖动旋转、滚轮缩放，按住 Shift 拖动平移。左下角可暂停、跳至完成或重播。浏览器需要 WebGL 2，无法使用时可切到 2D。
3. 点击主卧门 D02，或输入「主卧门向右移动 300 毫米」。按 1、2、3 查看原图、叠图和改后。橙色虚线是旧门位，绿色是改动。点击「应用修改」保存为 R1。Ctrl+Z 撤销，Ctrl+Shift+Z 重做。
4. 用「导出」下载 CAD 图纸或工程文件。要继续编辑现有工程，在「我的图纸」中导入 Lino CAD 的 JSON。

![三室户型重排与三维模型](docs/v3/jiuyue.png)

<a name="export"></a>

## 导出格式和支持范围

- 参数绘图支持单层矩形户型，开间 6.5–24 米，进深 5.6–18 米，1–3 间卧室、1–2 个卫生间、厨房、客餐厅和一间可选书房。部分组合需要更大的开间。面积为示意几何估算。
- 上传最大 4 MiB 的文本 DXF，绘图引擎尝试读取模型空间中的墙体、尺寸链与房名，确认后按参数重排。DXF 原件不会发给模型。请只处理有权使用的文件。公开售房图的参考参数经过人工录入。暂不接受 DWG。
- 参数户型支持沿水平墙移门、调整门宽和修改房间名。三维模型按当前图纸生成，墙高和家具用于空间示意。工作台暂不导出三维文件和视频。
- 浏览器本地存储保存工程、对话和已应用的版本。更换设备或清理浏览器前请下载 JSON。导入时将当前几何作为新工程 R0 打开，不恢复此前完整聊天与撤销记录。
- 导出二维 R2010 DXF，模型空间单位毫米，参数户型保留六个业务图层与原生 DIMENSION，还原工程保留分层轮廓、开门弧和原生门宽标注。中文样式引用微软雅黑，在其他环境可能需要替换字体。交付施工或报审前须核实现场条件并由专业人员复核。

<a name="api"></a>

## 接入自己的 API

**推荐 [LinoRoute](https://linoroute.com/)**。一把密钥就能在平台支持的 DeepSeek、GPT 等模型间切换。这项服务由 Lino CAD 作者运营，按量计费。你也可以自由选择其他服务商。

点击首页「接入自己的 API」或工作台右上角的「API」。选择服务商，填入在该平台创建的专用密钥，确认账户有权使用预填的模型，也可改填其他模型 ID。

| 服务商 | 预填模型 ID |
| --- | --- |
| **[LinoRoute](https://linoroute.com/)** · **推荐** | `deepseek-v4.1-flash` |
| [DeepSeek](https://platform.deepseek.com/api_keys) | `deepseek-flash` |
| [OpenAI](https://platform.openai.com/api-keys) | `gpt-4.1-mini` |
| [Gemini](https://aistudio.google.com/apikey) | `gemini-3.1-flash-lite` |
| [阿里云百炼](https://bailian.console.aliyun.com/) · 北京 | `qwen-plus` |
| [硅基流动](https://cloud.siliconflow.cn/account/ak) · 中国站 | `deepseek-ai/DeepSeek-V4-Flash` |
| [OpenRouter](https://openrouter.ai/settings/keys) | `openai/gpt-4.1-mini` |
| 自定义 · OpenAI 兼容 | 手动填写 |

![Lino CAD 的 API 设置，可选择推荐的 LinoRoute、其他预设服务商或自定义地址](docs/v3/settings.png)

「检测连接」只用 `GET /models` 查询模型列表。部分网关未实现此接口，可以直接填入已知的模型 ID 试用。对话通过 `POST /chat/completions` 发送，模型须能按指令返回 JSON。「AI 还原」还需要图像输入能力。实际可用性取决于服务商兼容性、账户权限和余额。

**自定义接入**适用于兼容 OpenAI Chat Completions 的服务。请在 Base URL 中填写带域名的 HTTPS 基础地址，如 `https://api.example.com/v1`。不要附加 `/chat/completions`、`/models`、密钥或查询参数。

- **GitHub Pages** 用户可直接填写地址。浏览器直接连接所选服务商，服务商须允许来自当前站点的跨域请求（CORS）。
- **自托管或 Docker 版** 通过自己的后端转发请求，适合服务商不支持 CORS 的情况。要启用「自定义」，部署者需在项目根目录的 `.env` 中设置 `LINO_CUSTOM_BASE_URL`，再重启后端或重新创建容器。该选项只能连接部署者指定的地址。
- 只在可信任的站点输入密钥。切换服务商、修改自定义地址或刷新页面都会清空密钥，也可在设置中手动清除。密钥只留在当前页面的内存中，应用不会写入工程、浏览器存储或数据库。
- 参数绘图的对话请求包含本次要求、至多四条近期消息、选中对象和必要的户型参数。还原工程的对话只发送本次要求、选中对象、图幅宽深、门洞与可编辑家具的必要参数，不附带原图或历史消息。规则模式不调用外部模型。
- 默认 `LINO_PUBLIC=1`。应用不使用站长的模型密钥。仅在自己控制的个人电脑上可显式配置 `LINO_PUBLIC=0`，使后端按顺序读取 `DEEPSEEK_API_KEY`、`.env` 的同名配置或用户主目录 `.deepseek/secrets/secrets.json` 中的 `entries.deepseek`。这个个人模式只能配合回环监听使用，切勿对外开放。
- 使用 Docker 时容器启用公开模式。请勿将密钥写入 `VITE_*` 变量、前端、源码、访问日志或录屏。

<a name="deploy"></a>

## 部署与本机启动

<a name="deploy-docker"></a>

### Docker

使用带 BuildKit 和 Compose v2 的 Docker，在项目根目录运行以下命令。

```sh
docker compose up -d --build
```

打开 [本机首页](http://127.0.0.1:8765/?lang=zh)，用 `docker compose down` 停止。默认端口只绑定本机。通过反向代理发布时，配置 HTTPS 和 `LINO_ALLOWED_HOSTS`。本机版和 Docker 版将图片或 PDF 原件送至自己的后端处理，预览、换页和识别时均会上传。详见 [Docker 与反向代理配置](docs/v3/DEPLOY.md)。

<a name="deploy-windows"></a>

### Windows

Windows 需要 uv 或带 py 启动器的 Python 3.12。完整发行包附带 dist，解压后双击 **start.cmd**，保留窗口，打开 [本机首页](http://127.0.0.1:8765/)。首次运行会联网安装 Python 依赖。使用纯源码包时还需要 Node.js 22.12 或更高版本与 npm。

也可在项目根目录用 PowerShell 运行以下命令。已有 `dist` 时可附加 `-SkipBuild`，端口占用时可附加 `-Port 8766`。用 `Ctrl+C` 停止服务。

```powershell
.\scripts\start.ps1
```

<a name="deploy-unix"></a>

### macOS 与 Linux

使用 Python 3.12、Node.js 22.12 以上版本和 npm。

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/package_source.py --source
npm ci
npm run build
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8765
```

前端采用 React、TypeScript、Vite 和 Three.js，后端使用 FastAPI、Pydantic 和 ezdxf。开发时保留 8765 后端，另开终端运行 `npm run dev`。

<a name="deploy-static"></a>

### 构建静态网站

使用 Python 3.12 和 Node.js 24，确保命令行中的 `python` 指向该解释器。首次构建需要联网下载并校验运行时依赖，无需安装 FastAPI 或配置密钥。

```sh
npm ci
npm run build:pages
python -m http.server 8080 --bind 127.0.0.1 --directory dist-pages
```

访问 [本地预览](http://127.0.0.1:8080/)。将整个 `dist-pages` 目录发布到支持 WebAssembly 的静态服务即可。使用 GitHub Pages 时，在仓库设置的 Pages 页面选择 GitHub Actions 作为发布源。推送到 `main` 后，[发布工作流](.github/workflows/pages.yml) 会自动构建并部署。

<a name="testing"></a>

## 测试和打包

修改 `backend/geometry.py`、`backend/drawing_primitives.py` 或许可证后，运行 `python scripts/package_source.py --sync-skill` 同步 Skill。构建会校验副本并生成独立的 Skill ZIP 和示例户型的三维预览。

在已启动服务的 Windows 开发机上运行以下命令。测试使用本地绘图或模拟上游响应，不需要付费模型。示例使用 uv 和 Chrome。运行 `browser_trace.py` 前，把已获授权的九樾广场售房说明书放在项目根目录并命名为 `jiuyue.pdf`，或替换命令中的路径。

```powershell
uv pip install --python .venv\Scripts\python.exe pytest playwright
.\.venv\Scripts\python.exe -m pytest -q tests
.\.venv\Scripts\python.exe tests\browser_smoke.py --channel chrome
.\.venv\Scripts\python.exe tests\browser_scene.py --channel chrome
.\.venv\Scripts\python.exe tests\browser_access.py --channel chrome
.\.venv\Scripts\python.exe tests\browser_trace.py --channel chrome --pdf .\jiuyue.pdf --output .runtime\trace
.\.venv\Scripts\python.exe scripts\package_source.py
```

打包脚本按照文件清单生成开源下载、带构建产物的完整包和测试图纸包。新增代码文件后，请同步检查打包清单。公开下载不包含 `.env`、虚拟环境、模型权重、用户工程或第三方原始图纸。

<a name="contact"></a>

## 联系与关注

关注公众号，获取绘图教程和项目更新。加好友请优先添加主微信，加不上时再用备用微信。

<table>
  <tr>
    <th align="center" width="256">公众号</th>
    <th align="center" width="256">主微信</th>
    <th align="center" width="256">备用微信</th>
  </tr>
  <tr>
    <td align="center" valign="middle"><a href="public/qrcodes/wechat-official.png"><img src="public/qrcodes/wechat-official.png" width="172" alt="关注微信公众号"></a></td>
    <td align="center" valign="middle"><a href="public/qrcodes/wechat.jpg"><img src="public/qrcodes/wechat.jpg" width="214" alt="添加主微信"></a></td>
    <td align="center" valign="middle"><a href="public/qrcodes/wechat-backup.jpg"><img src="public/qrcodes/wechat-backup.jpg" width="214" alt="添加备用微信"></a></td>
  </tr>
</table>

<a name="support"></a>

## 打赏支持

下方仅用于自愿打赏。感谢你支持 Lino CAD 的开发。

<table>
  <tr>
    <th align="center" width="384">微信打赏</th>
    <th align="center" width="384">支付宝打赏</th>
  </tr>
  <tr>
    <td align="center" valign="middle"><a href="public/qrcodes/wechat-pay.png"><img src="public/qrcodes/wechat-pay.png" width="286" alt="微信打赏"></a></td>
    <td align="center" valign="middle"><a href="public/qrcodes/alipay.jpg"><img src="public/qrcodes/alipay.jpg" width="262" alt="支付宝打赏"></a></td>
  </tr>
</table>

---

<p align="center">
  <a href="https://cad.quizwink.com/?lang=zh#studio"><strong>进入工作台</strong></a> &ensp;·&ensp;
  <a href="LICENSE">MIT</a> &ensp;·&ensp;
  <a href="public/THIRD_PARTY_NOTICES.txt">第三方前端组件许可</a>
</p>
