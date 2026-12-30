<h1 align="center"><img src="../public/logo.svg" width="36" alt=""> &nbsp;Lino CAD</h1>

<p align="center"><a href="../README.md" lang="zh">简体中文</a> &ensp;·&ensp; <strong>繁體中文</strong> &ensp;·&ensp; <a href="README.en.md" lang="en">English</a> &ensp;·&ensp; <a href="README.ja.md" lang="ja">日本語</a></p>

<p align="center">
  <strong>用一句話畫出格局，或從圖片與 PDF 擷取牆線、門窗。</strong><br>
  同步編輯平面圖與 3D 模型，匯出附尺寸標註的 DXF。免註冊，可自行選擇是否串接 AI。
</p>

<p align="center">
  <a href="https://cad.quizwink.com/?lang=zh-Hant"><img src="../.github/readme/open-zh-Hant.svg" width="164" alt="開啟線上版"></a> &nbsp;
  <a href="https://cad.quizwink.com/?lang=zh-Hant#studio"><img src="../.github/readme/studio-zh-Hant.svg" width="164" alt="進入工作區"></a>
</p>

<p align="center">
  <a href="#skill"><strong>安裝 Skill</strong></a>
  &ensp;·&ensp; <a href="https://github.com/taorobotics/lino-cad/archive/refs/heads/main.zip">下載原始碼</a>
  &ensp;·&ensp; <a href="../.github/readme/home-zh-Hant.png">繁體中文首頁截圖</a>
  &ensp;·&ensp; <a href="../docs/v3/CASES.md">三組 DXF 範例</a>
  &ensp;·&ensp; <a href="../LICENSE">MIT</a>
</p>

<p align="center">
  <a href="https://cad.quizwink.com/?lang=zh-Hant"><img src="../.github/readme/house-build.gif" width="900" alt="Lino CAD 建模動畫，從平面圖逐步建構出 3D 住宅模型"></a>
</p>

## 目錄

1. [用 Lino CAD Skill 畫格局圖](#skill)
2. [快速上手 · 移動一扇門](#start)
3. [工作區操作示範](#demos)
   1. [B 戶型 · 用 AI 旋轉沙發](#demo-ai)
   2. [C 戶型 · 用滑鼠拖曳床鋪](#demo-drag)
4. [贊助商](#sponsor)
5. [從圖片或 PDF 重建平面圖與 3D 模型](#trace)
6. [調整重建圖面的家具](#furniture)
7. [依參考尺寸建立參數化格局](#dimensions)
8. [匯出格式與支援範圍](#export)
9. [串接自己的 API](#api)
10. [部署與本機執行](#deploy)
    1. [Docker](#deploy-docker)
    2. [Windows](#deploy-windows)
    3. [macOS 與 Linux](#deploy-unix)
    4. [建置靜態網站](#deploy-static)
11. [測試與打包](#testing)
12. [聯絡與追蹤](#contact)
13. [打賞支持](#support)

<a name="skill"></a>

## 用 Lino CAD Skill 畫格局圖

用文字繪製單層矩形格局。AI 助理需能開啟連結、安裝 Skill 並執行 Python 3.10 或更新版本。繪圖無須另設模型 API 金鑰。

**01　安裝 Skill**

```text
請從以下網址安裝 lino-cad Skill。依目前 AI 助理支援的方式安裝，視需要在獨立環境中安裝相依套件，並確認能否使用。若已有同名 Skill，請先告知我，不要覆寫。
https://github.com/taorobotics/lino-cad/tree/main/skills/lino-cad
```

**02　試用 Skill**

```text
請用 Lino CAD Skill 畫一套面寬 12 公尺、進深 9 公尺的三房一廳兩衛格局。
```

### 依平台手動安裝

若助理無法自動安裝，請下載 [Skill ZIP](https://cad.quizwink.com/downloads/lino-cad-skill.zip)，展開對應平台的步驟。解壓縮後保留含有 `SKILL.md` 的完整 `lino-cad/` 資料夾。

在助理使用的 Python 虛擬環境中，進入技能目錄，執行 `python -m pip install -r requirements.txt` 安裝相依套件，再開啟新對話試用。

<details>
<summary><strong>Codex</strong></summary>

將 `lino-cad/` 放入 `~/.agents/skills/`。在 Codex CLI 或 IDE 擴充套件輸入 `$lino-cad` 並描述格局。 [官方文件](https://developers.openai.com/codex/skills/)

</details>

<details>
<summary><strong>ChatGPT</strong></summary>

若工作區允許上傳，在 Skills 中選擇 Add，再選 Upload from your computer，依提示上傳技能包。執行時還需工作區支援 Python 和所需的相依套件。 [官方文件](https://help.openai.com/en/articles/20001066-skills-in-chatgpt)

</details>

<details>
<summary><strong>Claude Code</strong></summary>

將 `lino-cad/` 放入 `~/.claude/skills/`。輸入 `/lino-cad` 並描述格局。 [官方文件](https://code.claude.com/docs/en/skills)

</details>

<details>
<summary><strong>Cursor</strong></summary>

將 `lino-cad/` 放入專案的 `.cursor/skills/`。在該專案的 Agent 對話傳送試用提示詞。 [官方文件](https://cursor.com/docs/context/skills)

</details>

<details>
<summary><strong>Google Antigravity</strong></summary>

將 `lino-cad/` 放入工作區根目錄的 `.agents/skills/`。在該工作區輸入 `/lino-cad` 並描述格局。 [官方文件](https://antigravity.google/docs/skills/)

</details>

<details>
<summary><strong>騰訊 WorkBuddy</strong></summary>

在「技能」中選擇「新增技能」，點選「上傳技能」，依提示選取本機技能包。在「已安裝」中確認 `lino-cad` 已啟用。 [官方文件](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Skills-Market)

</details>

### 查看與修改圖面

**查看圖面**　開啟離線 HTML 即可旋轉檢視格局。另有附原生尺寸標註的分層 DXF、SVG 和 PNG 平面圖，以及 Markdown 設計說明。

**繼續改圖**　請 Skill 重新開啟先前產生的專案 JSON，即可移動門洞、調整門寬或修改房間名稱。若要從圖片或 PDF 擷取牆線，請使用[網頁工作區](#trace)。

[官網說明](https://cad.quizwink.com/?lang=zh-Hant#skill)　·　[查看原始碼](https://github.com/taorobotics/lino-cad/tree/main/skills/lino-cad)　·　[下載 Skill ZIP](https://cad.quizwink.com/downloads/lino-cad-skill.zip)　·　[查看 3D 效果](https://cad.quizwink.com/downloads/lino-cad-preview.html)

<a name="start"></a>

## 先試著移動一扇門

[進入工作區](https://cad.quizwink.com/?lang=zh-Hant#studio)，新增空白圖面，選擇「規則模式」。貼上第一句，畫出面寬 12 公尺、進深 8 公尺的兩房一廳，另加一間書房。

```text
画一套开间 12 米、进深 8 米的两室一厅，带书房。
```

等平面圖和 3D 模型出現，再送出第二句，將書房門往右移 200 毫米。

```text
书房门向右移 200 毫米
```

按 <kbd>1</kbd>、<kbd>2</kbd>、<kbd>3</kbd> 切換「原圖」「疊圖」與「修改後」。核對門洞兩側的牆長，再按「套用修改」。要在 CAD 軟體接著畫，可下載 DXF。要回到 Lino CAD 繼續編輯，請儲存專案 JSON。

**免費繪圖，免註冊、免金鑰。** 參數繪圖、規則指令、免費辨識、3D 預覽、局部編輯與匯出皆可直接使用。選用 AI 時，請自備 API 金鑰，由模型供應商依用量收費。自行架站需負擔主機與網路費用。

**語言與圖面。** 介面與內建範例支援簡體中文、繁體中文、英文和日文。規則模式主要辨識簡體中文的自由輸入，因此上方指令保留可直接貼上的簡體原文。切換語言後，畫面上的內建標籤會跟著更新，專案保留原始名稱，CAD 檔保留中文標註。

[GitHub Pages 線上版](https://cad.quizwink.com/?lang=zh-Hant)透過 Pyodide 在瀏覽器背景執行 Python 繪圖引擎，並用 PDF.js 讀取指定頁面。首次繪圖、辨識和匯出時會分批下載元件，請稍候。規則繪圖與免費辨識均在本機執行。專案只存在目前的瀏覽器，換裝置前請先匯出 JSON。

<a name="demos"></a>

## 工作區操作示範

兩張原圖都出自深圳市住房和建設局公開的[九樾廣場售房說明書](https://zjj.sz.gov.cn/attachment/1/1212/1212601/10226254.pdf#page=11)。第 11 頁為 B 戶型，第 12 頁為 C 戶型。家具由 Lino CAD 加入，僅供示意。

<a name="demo-ai"></a>

### B 戶型 · 用 AI 旋轉沙發

這段動畫重現先前以 DeepSeek Flash 實測的結果。讓沙發 F10 順時針旋轉 90°，在平面圖與 3D 模型中預覽新朝向，再按「套用修改」。

<p align="center"><img src="../.github/readme/studio-ai-zh-Hant.gif" width="960" alt="九樾廣場 B 戶型，預覽沙發 F10 順時針旋轉 90° 的效果並套用修改"></p>

<a name="demo-drag"></a>

### C 戶型 · 用滑鼠拖曳床鋪

用滑鼠拖曳床鋪 F01，平面圖與 3D 模型會即時同步。放開滑鼠後，確認新位置，再按「套用修改」。全程無需 AI。

<p align="center"><img src="../.github/readme/studio-drag-zh-Hant.gif" width="960" alt="九樾廣場 C 戶型，拖曳床鋪 F01 時，平面圖與 3D 模型同步預覽新位置"></p>

<a name="sponsor"></a>

## 贊助商

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <a href="https://linoroute.com/"><img src="../public/linoroute/linoroute-gateway.svg" width="520" alt="LinoRoute · API 轉接服務"></a>
      <h3><a href="https://linoroute.com/">API 轉接服務</a></h3>
      用一組金鑰呼叫 DeepSeek、GPT、Claude 等模型。<br>
      <sub>依用量計費，可直接串接 Lino CAD，無須訂閱會員。</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <a href="https://shop.linoroute.com/"><img src="../public/linoroute/linoroute-membership.svg" width="520" alt="LinoRoute · AI 會員代購"></a>
      <h3><a href="https://shop.linoroute.com/">AI 會員代購</a></h3>
      代為開通或續訂 ChatGPT、Claude、Gemini 會員，供官網或 App 使用。<br>
      <sub>會員不含 API 額度。目前無法在中國大陸購買或使用。</sub>
    </td>
  </tr>
  <tr>
    <td align="center"><a href="https://linoroute.com/"><img src="../.github/readme/api-zh-Hant.svg" width="132" alt="查看串接方式"></a></td>
    <td align="center"><a href="https://shop.linoroute.com/"><img src="../.github/readme/plans-zh-Hant.svg" width="132" alt="查看會員方案"></a></td>
  </tr>
</table>

<p align="center"><sub>兩項 LinoRoute 服務皆由 Lino CAD 作者經營。使用免費繪圖功能無須購買。</sub></p>

<a name="trace"></a>

## 從圖片或 PDF 重建平面圖與 3D 模型

1. 在工作區按「參考圖」，選取 PDF、PNG、JPEG 或 WebP，檔案上限 24 MiB。可用[深圳市住房和建設局公布的九樾廣場售房說明書](https://zjj.sz.gov.cn/attachment/1/1212/1212601/10226254.pdf#page=11)試做，第 11 頁是 B 戶型，第 12 頁是 C 戶型。
2. 檢查自動建議的範圍，保留房屋外框，排除說明文字與尺寸線。按「在圖上選兩點」，點選底部總寬尺寸線的兩端。B 輸入 **9400 毫米**，C 輸入 **9200 毫米**。直接填入選框寬度，會把外凸構件和留白也算進比例。
3. 「免費辨識」會找出牆線、平行線、門扇及 90° 開門弧，依原位轉成向量圖。「AI 還原」需先接上支援圖片輸入的模型。系統將標有候選編號的選區 JPEG 與線組特徵送至所選模型，協助判斷圖層。沒有候選線組時不呼叫模型。供應商可能依用量收費。
4. 並排放大或切換「疊圖」比對。若分類有誤，按「修正分層」，選擇目的圖層，再點選向量圖中的輪廓。操作可復原，開門弧不能重新分類。SVG 只匯出可見圖層，DXF 和幾何 JSON 則包含全部圖層。未校正比例的辨識結果匯出為 DXF 時，每單位代表一像素，校正後為一毫米。
5. 完成比例校正後，按「進入 3D 工作區」。系統會沿輪廓建立樓板，再依序組起牆體、窗框和門扇，並在空間足夠的地方擺放家具。點選一扇門，或在水平牆段有足夠空間時輸入 `D01 向左移动 300 毫米`。切換原圖、疊圖和修改後的畫面，確認兩個視圖再套用。門寬標註、DXF 與專案 JSON 都會同步更新。
6. 手邊已有校正比例的幾何 JSON，可從「我的圖面」直接匯入。若要保留調整後的門位和家具，請在工作區匯出專案 JSON。

**需要人工核對的地方。** 建議使用單戶、線條清晰、牆線以水平和垂直為主的平面圖。選區長邊會縮放至 1,400 像素。細線、壓縮雜訊與低解析度都會影響精度。門扇辨識依據直線與 90° 圓弧，拉門或未完全打開的門可能只留下外框。請另行核對空調百葉、欄杆及隔間牆。

圖層統計計算的是輪廓群組和辨識出的門扇，無法據此判斷實際窗戶數量或牆體結構。3D 採用示意的剖切高度。平開門可沿連續的水平或垂直牆段移動，也可修改門寬。幾何檢查無法判定牆體能否安全拆改。

<a name="furniture"></a>

## 調整重建圖面的家具

系統會依牆窗、門洞和可用空間提出配置建議，平面圖與 3D 模型共用位置和尺寸。按 3D 工具列的「家具示意」，或在 2D「圖層」選單切換，兩個視圖會一起更新。重播建模動畫可看到家具進場。配置過程不需額外呼叫 AI，初次開啟舊版專案也會自動補上家具清單。

- 在任一視圖按住家具拖曳，兩側同步預覽。位置以 10 毫米為單位取整，放開時檢查落點。按 <kbd>Esc</kbd> 取消拖曳。在 3D 空白處拖曳可旋轉視角，按住 <kbd>Shift</kbd> 拖曳則可平移。
- 選取家具即可左轉、右轉或轉向 180°。也可以貼上 `把沙发顺时针旋转 90 度` 或 `把选中的床向下移动 300 毫米`。圖面的右方和下方為正向，旋轉視角不會改變座標。若有多張床，請先點選，或用 F 編號指定。只說 `换个方向` 會順時針轉 90°。
- 橘色虛線標出原位置。按「套用修改」確認，或按「捨棄」還原。支援復原、重做與檢視過去版本。拖曳及旋轉按鈕不呼叫模型。
- 每次只能調整一件家具，且必須留在原本的房間。若碰到牆窗、其他家具或開門範圍，系統會拒絕移動。若無法原地旋轉，系統會在附近尋找可放置的位置，並在預覽中列出位移。地毯只作裝飾，餐桌椅視為一組。

家具、廚櫃和衛浴設備皆為示意，部分區域可能留白或判斷錯用途。請核對實際配置、走道淨寬與水電管線。專案 JSON 會儲存家具位置和方向，重建圖面的 DXF 只保留原圖中既有的設備線條，不加入建議家具。

<a name="dimensions"></a>

## 依參考尺寸建立參數化格局

想比較不同隔間方式，可依原圖尺寸和房間數產生新的矩形格局。需要保留原有輪廓時，請使用[原圖重建](#trace)。

1. 在「參考圖」選擇九樾廣場 C 戶型，確認 9200 × 8600 毫米、三房一衛，按「免費產生」進入雙視圖。
2. 3D 視圖會陸續建立牆體、窗框、家具及門扇。拖曳可旋轉視角，滾輪可縮放，按住 <kbd>Shift</kbd> 拖曳可平移。左下角可暫停、跳至完成或重播。3D 需要 WebGL 2，瀏覽器不支援時可切換為 2D。
3. 點選主臥門 D02，或輸入 `主卧门向右移动 300 毫米`。疊圖中橘色虛線是原門位，綠色是調整結果。套用後會儲存為 R1。按 <kbd>Ctrl+Z</kbd> 復原，按 <kbd>Ctrl+Shift+Z</kbd> 重做。
4. 按「匯出」下載 CAD 圖面或專案檔。下次從「我的圖面」匯入 Lino CAD 專案 JSON 即可繼續編輯。

![三房格局重新配置後的平面圖與 3D 模型，簡體中文介面](../docs/v3/jiuyue.png)

<a name="export"></a>

## 匯出格式與支援範圍

- **參數繪圖**支援單層矩形格局，面寬 6.5–24 公尺、進深 5.6–18 公尺，可配置 1–3 間臥室、1–2 間衛浴、廚房、客餐廳和一間選配書房。部分組合需要較大面寬，面積為幾何估算值。
- **DXF 參考圖**接受最大 4 MiB 的文字格式 DXF。引擎會嘗試讀取模型空間中的牆體、尺寸鏈與房名，確認後依參數重新配置。DXF 原檔不會傳給模型。公開售房圖的參考數值由人工輸入。目前不支援 DWG，請僅處理有權使用的檔案。
- **局部編輯**支援在參數格局中沿水平牆移門、更改門寬和重新命名房間。3D 模型依現有圖面產生，牆高與家具供空間示意。目前無法匯出 3D 檔案或影片。
- **專案 JSON**可用來轉移圖面。瀏覽器會儲存專案、對話和已套用的版本。清除網站資料前請先備份。匯入時會以現有幾何建立新的 R0，不會還原完整對話和復原紀錄。
- **CAD 交付**採用 2D R2010 DXF，工作區的模型空間單位為毫米。參數格局保留六個圖層與原生 `DIMENSION`，重建圖面保留分層輪廓、開門弧及原生門寬標註。中文樣式使用微軟雅黑，必要時請替換字型。施工或送審前，請依現場條件核實並交由專業人員複核。

<a name="api"></a>

## 串接自己的 API

**推薦 [LinoRoute](https://linoroute.com/)**。用一組金鑰就能在平台支援的 DeepSeek、GPT 等模型之間切換。這項服務由 Lino CAD 作者經營，依用量計費。你也可以自由選擇其他供應商。

從首頁或工作區右上角開啟 API 設定。選擇供應商，填入在該平台建立的專用金鑰，確認帳戶可使用預設模型，或改填其他模型 ID。

| 供應商 | 預設模型 ID |
| --- | --- |
| **[LinoRoute](https://linoroute.com/)** · **推薦** | `deepseek-v4.1-flash` |
| [DeepSeek](https://platform.deepseek.com/api_keys) | `deepseek-flash` |
| [OpenAI](https://platform.openai.com/api-keys) | `gpt-4.1-mini` |
| [Gemini](https://aistudio.google.com/apikey) | `gemini-3.1-flash-lite` |
| [阿里雲百鍊](https://bailian.console.aliyun.com/) · 北京 | `qwen-plus` |
| [矽基流動](https://cloud.siliconflow.cn/account/ak) · 中國站 | `deepseek-ai/DeepSeek-V4-Flash` |
| [OpenRouter](https://openrouter.ai/settings/keys) | `openai/gpt-4.1-mini` |
| 自訂 · OpenAI 相容 | 自行填寫 |

![Lino CAD 的 API 設定，可選擇推薦的 LinoRoute、其他預設供應商或自訂網址](../docs/v3/settings-zh-Hant.png)

「測試連線」只透過 `GET /models` 取得模型清單。若閘道未提供這個介面，可直接填入已知的模型 ID 試用。對話使用 `POST /chat/completions`，模型須能依指示回傳 JSON。「AI 還原」還需要支援圖片輸入。實際能否使用取決於相容性、帳戶權限及餘額。

**自訂連線**適用於相容 OpenAI Chat Completions 的服務。請在 Base URL 欄位輸入含網域名稱的 HTTPS 基底網址，例如 `https://api.example.com/v1`。請勿附加 `/chat/completions`、`/models`、金鑰或查詢參數。

- **GitHub Pages** 版可直接填入網址。瀏覽器會直接連線至所選的供應商，對方須允許來自本站的跨來源請求（CORS）。
- **自行架設或使用 Docker** 時，請求由自己的後端轉送，適合供應商不支援 CORS 的情況。若要啟用「自訂」，請由管理員在專案根目錄的 `.env` 設定 `LINO_CUSTOM_BASE_URL`，再重新啟動後端或重新建立容器。這個選項只能連到管理員指定的網址。
- 請只在可信任的網站輸入金鑰。切換供應商、變更自訂網址或重新整理頁面時，金鑰都會清除，也可在設定中手動清除。金鑰只保留在目前頁面的記憶體中，應用程式不會將金鑰寫入專案、瀏覽器儲存空間或資料庫。
- 參數繪圖的模型請求包含本次指令、最多四則近期訊息、選取物件及必要的格局參數。重建專案只傳本次指令、選取物件、圖幅寬深及門洞與可編輯家具的必要參數，不附原圖或歷史對話。規則模式不呼叫外部模型。
- 預設 `LINO_PUBLIC=1`，由每位使用者自備金鑰。僅限自己控制、只監聽本機回送位址的電腦可設定 `LINO_PUBLIC=0`。此時依序讀取 `DEEPSEEK_API_KEY`、`.env` 的同名設定，或 `~/.deepseek/secrets/secrets.json` 中的 `entries.deepseek`。切勿將個人模式對外開放。
- Docker 預設啟用公開模式。請勿把金鑰寫入 `VITE_*` 變數、建置設定、原始碼、存取紀錄或螢幕錄影。

<a name="deploy"></a>

## 部署與本機執行

<a name="deploy-docker"></a>

### Docker

使用支援 BuildKit 與 Compose v2 的 Docker，在專案根目錄執行以下指令。

```sh
docker compose up -d --build
```

開啟[本機首頁](http://127.0.0.1:8765/?lang=zh-Hant)，以 `docker compose down` 停止。預設連接埠只綁定本機回送位址。對外提供服務時，請設定 HTTPS 與 `LINO_ALLOWED_HOSTS`。本機版和 Docker 版在預覽、換頁和辨識時會將完整圖片或 PDF 送到自己的後端。詳見 [Docker 與反向代理說明](../docs/v3/DEPLOY.md)。

<a name="deploy-windows"></a>

### Windows

準備 uv 或附 `py` 啟動器的 Python 3.12。完整發行包已包含 `dist`，解壓縮後按兩下 **start.cmd**，保留視窗並開啟[本機首頁](http://127.0.0.1:8765/?lang=zh-Hant)。首次啟動會連網安裝 Python 相依套件。若使用原始碼，還需要 Node.js 22.12 以上版本與 npm。

也可在專案根目錄使用 PowerShell。已有 `dist` 時可加上 `-SkipBuild`，連接埠被占用時可加上 `-Port 8766`。按 <kbd>Ctrl+C</kbd> 停止。

```powershell
.\scripts\start.ps1
```

<a name="deploy-unix"></a>

### macOS 與 Linux

請使用 Python 3.12、Node.js 22.12 以上版本與 npm。

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/package_source.py --source
npm ci
npm run build
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8765
```

前端採用 React、TypeScript、Vite、Three.js，後端使用 FastAPI、Pydantic、ezdxf。開發時保留 8765 的後端服務，另開終端機執行 `npm run dev`。

<a name="deploy-static"></a>

### 建置靜態網站

使用 Python 3.12 與 Node.js 24，確認終端機的 `python` 指向該版本。首次建置需連網下載並驗證執行元件，無須安裝 FastAPI 或設定金鑰。

```sh
npm ci
npm run build:pages
python -m http.server 8080 --bind 127.0.0.1 --directory dist-pages
```

開啟[本機預覽](http://127.0.0.1:8080/?lang=zh-Hant)。將整個 `dist-pages` 目錄部署到支援 WebAssembly 的靜態主機。使用 GitHub Pages 時，在 **Settings → Pages** 選擇 GitHub Actions 作為發布來源。推送至 `main` 後，[發布工作流程](../.github/workflows/pages.yml)會自動建置與部署。

<a name="testing"></a>

## 測試與打包

修改 `backend/geometry.py`、`backend/drawing_primitives.py` 或授權條款後，執行 `python scripts/package_source.py --sync-skill` 同步 Skill。建置時會檢查副本並產生獨立的 Skill ZIP 和範例格局的 3D 預覽。

在已啟動本機服務的 Windows 開發機上使用 uv 與 Chrome。測試採用本機幾何運算或模擬的供應商回應。執行 `browser_trace.py` 前，請將有權使用的九樾廣場售房說明書放在專案根目錄並命名為 `jiuyue.pdf`，或修改下方路徑。

```powershell
uv pip install --python .venv\Scripts\python.exe pytest playwright
.\.venv\Scripts\python.exe -m pytest -q tests
.\.venv\Scripts\python.exe tests\browser_smoke.py --channel chrome
.\.venv\Scripts\python.exe tests\browser_scene.py --channel chrome
.\.venv\Scripts\python.exe tests\browser_access.py --channel chrome
.\.venv\Scripts\python.exe tests\browser_trace.py --channel chrome --pdf .\jiuyue.pdf --output .runtime\trace
.\.venv\Scripts\python.exe scripts\package_source.py
```

打包程式依清單建立原始碼包、含前端建置結果的完整包及測試圖面包。新增程式檔後請同步更新清單。公開下載不包含 `.env`、虛擬環境、模型權重、使用者專案或第三方原始圖面。

<a name="contact"></a>

## 聯絡與追蹤

關注公眾號，取得繪圖教學與專案近況。加好友請優先使用主微信，無法加入時再用備用微信。

<table>
  <tr>
    <th align="center" width="256">公眾號</th>
    <th align="center" width="256">主微信</th>
    <th align="center" width="256">備用微信</th>
  </tr>
  <tr>
    <td align="center" valign="middle"><a href="../public/qrcodes/wechat-official.png"><img src="../public/qrcodes/wechat-official.png" width="172" alt="關注微信公眾號"></a></td>
    <td align="center" valign="middle"><a href="../public/qrcodes/wechat.jpg"><img src="../public/qrcodes/wechat.jpg" width="214" alt="加入主微信好友"></a></td>
    <td align="center" valign="middle"><a href="../public/qrcodes/wechat-backup.jpg"><img src="../public/qrcodes/wechat-backup.jpg" width="214" alt="加入備用微信好友"></a></td>
  </tr>
</table>

<a name="support"></a>

## 打賞支持

下方僅供自願打賞。感謝你支持 Lino CAD 的開發。

<table>
  <tr>
    <th align="center" width="384">微信打賞</th>
    <th align="center" width="384">支付寶打賞</th>
  </tr>
  <tr>
    <td align="center" valign="middle"><a href="../public/qrcodes/wechat-pay.png"><img src="../public/qrcodes/wechat-pay.png" width="286" alt="微信打賞"></a></td>
    <td align="center" valign="middle"><a href="../public/qrcodes/alipay.jpg"><img src="../public/qrcodes/alipay.jpg" width="262" alt="支付寶打賞"></a></td>
  </tr>
</table>

---

<p align="center">
  <a href="https://cad.quizwink.com/?lang=zh-Hant#studio"><strong>進入工作區</strong></a> &ensp;·&ensp;
  <a href="../LICENSE">MIT</a> &ensp;·&ensp;
  <a href="../public/THIRD_PARTY_NOTICES.txt">第三方前端元件授權</a>
</p>
