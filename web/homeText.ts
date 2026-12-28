import { t } from './i18n'

export function serviceList() {
  return [
    {
      href: 'https://linoroute.com/',
      art: 'gateway',
      title: t('API 中转站','API 中轉站','API gateway','API ゲートウェイ'),
      description: t(
        '用一个 API 密钥调用 DeepSeek、GPT、Claude 等模型。',
        '用一組 API 金鑰呼叫 DeepSeek、GPT、Claude 等模型。',
        'Connect to DeepSeek, GPT, Claude and other models with one API key.',
        '1 つの API キーで DeepSeek、GPT、Claude などを利用できます。',
      ),
      note: t(
        '按调用量计费，可直接接入 Lino CAD，无需购买会员。',
        '依用量計費，可直接接入 Lino CAD，無需購買會員。',
        'Use it directly in Lino CAD. Pay for API usage without a subscription.',
        'Lino CAD から直接利用できます。従量課金制で、会員登録プランは不要です。',
      ),
      action: t('查看接入方式','查看接入方式','View API options','接続方法を見る'),
    },
    {
      href: 'https://shop.linoroute.com/',
      art: 'membership',
      title: t('AI 会员代充','AI 會員代儲','AI subscriptions','AI サブスク'),
      description: t(
        '开通或续费 ChatGPT、Claude、Gemini 会员，在官网或 App 使用。',
        '開通或續訂 ChatGPT、Claude、Gemini 會員，在官網或 App 使用。',
        'Start or renew a ChatGPT, Claude or Gemini plan for the web or app.',
        'ChatGPT、Claude、Gemini の Web・アプリ用サブスクリプションを新規契約・更新できます。',
      ),
      note: t(
        '会员不含 API 额度。暂不支持在中国大陆购买或使用。',
        '會員不含 API 額度。暫不支援在中國大陸購買或使用。',
        'API credits are separate. Purchase and use are unavailable in mainland China.',
        'API 利用料は別途必要です。中国本土では購入・利用できません。',
      ),
      action: t('查看会员套餐','查看會員方案','View plans','プランを見る'),
    },
  ]
}

export function guide() {
  return [
    [t('免费使用需要 API 密钥吗？','需要 API 金鑰才能使用嗎？','Do I need an API key?','API キーは必要ですか？'),
      t('规则绘图、三维预览、局部修改和导出均免费，无需密钥。AI 对话由所选服务商计费。想用一个密钥切换多家模型，推荐 LinoRoute。也可直连 DeepSeek、OpenAI 等服务商，或接入自定义的 OpenAI 兼容接口。',
        '規則繪圖、3D 預覽、局部編輯及匯出皆免費，無需金鑰。AI 對話由所選服務商計費。想用一把金鑰切換多家模型，推薦 LinoRoute。也可直連 DeepSeek、OpenAI 等服務，或使用自訂的 OpenAI 相容介面。',
        'Drawing with rules, 3D previews, edits and exports are free without a key. Your provider bills you for AI chat. We recommend LinoRoute for switching between models with one key. You can also select DeepSeek, OpenAI or another provider, or use a custom OpenAI-compatible endpoint.',
        'ルールによる作図、3D プレビュー、編集、書き出しはキー不要で無料です。AI チャットの料金は提供元から請求されます。1 つのキーで複数社のモデルを使うには LinoRoute がおすすめです。DeepSeek や OpenAI などに直接接続したり、OpenAI 互換の接続先を指定したりすることもできます。')],
    [t('可以上传自己的图纸吗？','可以匯入自己的圖面嗎？','Can I import my own drawing?','手持ちの図面を使えますか？'),
      t('点「参考图」上传 PDF、PNG、JPG 或 WebP（最大 24 MiB）。框选户型，标定已知距离后可提取原图线稿。AI 还原需要支持图片的模型。文本 DXF（最大 4 MiB）仅用于提取尺寸和房间数后重排。',
        '使用「參考圖」匯入 PDF、PNG、JPG 或 WebP（上限 24 MiB），框選格局並校正已知長度。AI 重建需使用支援圖片的模型。文字 DXF（上限 4 MiB）只取尺寸與房間數重新配置。',
        'Import a PDF, PNG, JPG or WebP up to 24 MiB. Crop the plan and calibrate a known distance to trace it. AI tracing requires a vision model. Text DXF imports up to 4 MiB supply dimensions and room counts for a new layout.',
        '24 MiB までの PDF、PNG、JPG、WebP を読み込み、範囲と既知の寸法を指定します。AI トレースには画像対応モデルが必要です。テキスト DXF は 4 MiB までで、寸法と部屋数から新しい間取りを作ります。')],
    [t('怎样让户型图更接近我的想法？','怎樣指定想要的格局？','How do I specify a layout?','間取りの条件はどう指定しますか？'),
      t('说明开间、进深或面积，再写卧室、卫生间数量和是否带书房。参数户型支持单层矩形，1–3 间卧室、1–2 个卫生间。也可以直接修改示例的参数。',
        '指定面寬、進深或面積，再說明臥室、衛浴數量及是否需要書房。參數格局支援單層矩形、1–3 間臥室與 1–2 間衛浴，可直接調整範例。',
        'Choose a preset or enter dimensions in the studio. Rectangular single-floor plans support one to three bedrooms, one or two bathrooms and an optional study. Local rules understand Chinese commands and the translated presets.',
        '例を選ぶか、作業画面で寸法を設定します。長方形の平屋に寝室 1〜3 室、浴室 1〜2 室、任意で書斎を設けられます。ルールモードは中国語の定型指示と翻訳済みの例文に対応しています。')],
    [t('可以看自己户型的建造动画吗？','可以播放自己格局的建造動畫嗎？','Can I animate my own plan?','自分の間取りも 3D で再生できますか？'),
      t('可以。工作台按当前图纸生成三维模型。图片或 PDF 还原的工程支持在平面或三维视图拖动、旋转示意家具。确认修改后，两侧视图同步更新。',
        '可以。工作區會依目前圖面建立 3D 模型。從圖片或 PDF 重建的專案可在兩種視圖拖曳及旋轉家具，確認後同步更新。',
        'Yes. The studio builds a 3D model from the current drawing. In plans traced from an image or PDF, move or rotate suggested furniture in either view. Both views update together.',
        'はい。現在の図面から 3D モデルを組み立てます。画像や PDF からトレースした図面では、提案された家具を移動・回転できます。両方のビューが連動します。')],
    [t('图纸存在哪里？','圖面儲存在哪裡？','Where are my plans saved?','図面はどこに保存されますか？'),
      t('图纸和版本保存在当前浏览器。换设备前请导出工程 JSON。','圖面與版本儲存在目前的瀏覽器。更換裝置前請先匯出專案 JSON。','Plans and versions stay in this browser. Export a project JSON file before switching devices. ','図面と履歴はこのブラウザに保存されます。端末の変更前に JSON を書き出してください。') +
      (import.meta.env.MODE === 'pages'
        ? t('免费识图和绘图在本机运行。使用 AI 时，浏览器会将密钥、请求和必要参数直发所选服务商。','免費辨識與繪圖在裝置上執行。使用 AI 時，瀏覽器會直接傳送金鑰、請求及必要參數給服務商。','Free drawing and tracing run on your device. AI requests send the key, prompt and relevant parameters directly to your provider. ','無料の作図とトレースは端末内で動作します。AI 使用時はキー、指示、必要な情報を提供元に直接送信します。')
        : t('绘图由本站后端计算。AI 请求通过后端向服务商转发密钥、要求和必要参数。','本站伺服器執行繪圖，並在使用 AI 時轉送金鑰、請求與必要參數給服務商。','This server computes drawings and forwards AI requests, keys and relevant parameters to your provider. ','サーバーが描画を処理し、AI 使用時はキー、指示、必要な情報を提供元へ転送します。')) +
      t('参数图对话会附带近期消息，AI 还原会发送选区图像和候选线条，密钥刷新后清除。','參數圖對話包含近期訊息，AI 重建會傳送選區圖片與候選線條，重新整理後清除金鑰。','Parametric chat includes recent messages. AI tracing sends the selected crop and line candidates. Reloading clears your key.','パラメータ図面の会話には直近の履歴が含まれ、AI トレースでは選択範囲の画像と線の候補を送ります。再読み込みでキーは消去されます。')],
    [t('能直接修改现有的 DWG 吗？','能直接編輯 DWG 嗎？','Can I edit a DWG file?','DWG は編集できますか？'),
      t('暂不支持 DWG。可以重新打开工程 JSON 或将分层 DXF 导入 CAD 软件继续编辑。','目前不支援 DWG。可重新開啟專案 JSON，或將分層 DXF 匯入 CAD 軟體。','DWG import is unavailable. Reopen project JSON here or continue with the exported DXF in your CAD software.','DWG の読み込みには未対応です。JSON を再度開くか、DXF を CAD ソフトで編集できます。')],
    [t('可以用于施工吗？','可直接用於施工嗎？','Are the plans construction-ready?','そのまま施工に使えますか？'),
      t('图纸仅供方案讨论。施工前请核对现场尺寸，并请专业人员复核安全和规范要求。','圖面僅供討論。施工前請核對現場尺寸並請專業人員審核安全及法規要求。','These are concept drawings. Check dimensions on site and obtain professional review before construction.','検討用の図面です。施工前に現場の寸法と安全性、法令への適合を専門家に確認してください。')],
  ]
}
