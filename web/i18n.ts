import { useSyncExternalStore } from 'react'

export const languages = {
  zh: { name: '简体中文', tag: 'zh-CN' },
  'zh-Hant': { name: '繁體中文', tag: 'zh-Hant' },
  en: { name: 'English', tag: 'en' },
  ja: { name: '日本語', tag: 'ja' },
}
export type Locale = keyof typeof languages
const preference = 'lino-cad.locale'
const listeners = new Set<() => void>()

function language(code: string | null): Locale | undefined {
  if (!code) return
  if (/^zh-(tw|hk|mo|hant)(-|$)/i.test(code)) return 'zh-Hant'
  if (/^zh(-|$)/i.test(code)) return 'zh'
  if (/^en(-|$)/i.test(code)) return 'en'
  if (/^ja(-|$)/i.test(code)) return 'ja'
}
function readLocale(): Locale {
  if (typeof window === 'undefined') return 'zh'
  const requested = language(new URLSearchParams(location.search).get('lang'))
  if (requested) return requested
  try {
    return language(localStorage.getItem(preference)) ?? 'zh'
  } catch {
    return 'zh'
  }
}
let current = readLocale()
export function locale() { return current }

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  return () => { listeners.delete(onChange) }
}

export function useLocale() {
  return useSyncExternalStore(subscribe, locale)
}

export function setLocale(next: Locale) {
  const url = new URL(location.href)
  url.searchParams.set('lang', next)
  history.replaceState(history.state, '', url)
  try {
    localStorage.setItem(preference, next)
  } catch {
    // The URL still preserves the active language with storage disabled.
  }
  current = next
  listeners.forEach(notify => notify())
}

export function t(zh: string, tw: string, en: string, ja: string): string {
  return current === 'zh' ? zh : current === 'zh-Hant' ? tw : current === 'en' ? en : ja
}

export function updateDocument() {
  document.documentElement.lang = languages[current].tag
  document.title = 'Lino CAD · ' + t('AI 户型制图与三维预览','AI 格局繪圖與 3D 預覽','AI Floor Plans & 3D Preview','AI 間取り作成と 3D プレビュー')
  document.querySelector('meta[name="description"]')?.setAttribute('content', t(
    '从一句话、图片或 PDF 开始绘制户型。同步编辑平面图和 3D 模型，免费导出带标注的 DXF。',
    '用文字、圖片或 PDF 繪製平面圖。同步編輯 2D 與 3D 模型，免費匯出含標註的 DXF。',
    'Create editable floor plans from a brief, image or PDF. Review changes in 2D and 3D and export a dimensioned DXF for free.',
    '文章や画像、PDF から間取りを作成。平面図と 3D モデルを連動させ、寸法付きの DXF を無料で書き出せます。',
  ))
}

type Translation = [string, string, string]
const names: Record<string, Translation> = {
  '未命名户型': ['未命名格局','Untitled plan','名称未設定'],
  '南园住宅': ['南園住宅','South Garden','南庭の家'],
  '梧桐公寓': ['梧桐公寓','Sycamore Flat','桐のアパート'],
  '林间居所': ['林間居所','Woodland House','森の住まい'],
  '原图还原': ['原圖重建','Traced plan','図面トレース'],
  '导入工程': ['匯入專案','Imported project','読み込んだ図面'],
  '客厅': ['客廳','Living','リビング'],
  '卧室': ['臥室','Bedroom','寝室'],
  '主卧': ['主臥','Main bed','主寝室'],
  '次卧': ['次臥','Bed 2','洋室 2'],
  '次卧2': ['次臥2','Bed 3','洋室 3'],
  '卫生间': ['衛浴','Bath','浴室'],
  '卫生间2': ['衛浴2','Bath 2','浴室 2'],
  '厨房': ['廚房','Kitchen','キッチン'],
  '书房': ['書房','Study','書斎'],
  '入户门': ['大門','Entry door','玄関ドア'],
  '平开门': ['平開門','Hinged door','開き戸'],
  '门': ['門','Door','ドア'],
  '床': ['床','Bed','ベッド'],
  '衣柜': ['衣櫃','Wardrobe','クローゼット'],
  '餐桌': ['餐桌','Dining table','食卓'],
  '橱柜': ['廚櫃','Cabinets','収納棚'],
  '水槽': ['水槽','Sink','シンク'],
  '灶台': ['爐台','Cooktop','コンロ'],
  '马桶': ['馬桶','Toilet','便器'],
  '洗手台': ['洗手台','Vanity','洗面台'],
  '地毯': ['地毯','Rug','ラグ'],
  '电视柜': ['電視櫃','TV unit','テレビ台'],
  '沙发': ['沙發','Sofa','ソファ'],
  '茶几': ['茶几','Coffee table','ローテーブル'],
  '墙体': ['牆體','Walls','壁'],
  '门与开启线': ['門與開啟線','Doors & swings','ドアと開閉線'],
  '窗户': ['窗戶','Windows','窓'],
  '家具': ['家具','Furniture','家具'],
  '尺寸标注': ['尺寸標註','Dimensions','寸法'],
  '房间与面积': ['房間與面積','Rooms & areas','部屋と面積'],
  '总宽（mm）': ['總寬（mm）','Width (mm)','間口（mm）'],
  '进深（mm）': ['進深（mm）','Depth (mm)','奥行き（mm）'],
  '卧室数': ['臥室數','Bedroom count','寝室の数'],
  '卫生间数': ['衛浴數','Bathroom count','浴室の数'],
  '移动距离（mm）': ['移動距離（mm）','Distance (mm)','移動距離（mm）'],
  '门洞宽度（mm）': ['開口寬度（mm）','Door width (mm)','ドア幅（mm）'],
  '本地指令': ['本機指令','Local rules','ローカル処理'],
}

export function layoutTitle(beds: number, baths: number, study: boolean, saved = false) {
  const zh = beds + ' 室 1 厅 ' + baths + ' 卫' + (study ? ' + 书房' : '')
  if (saved) return zh + ' 方案'
  return t(zh,
    beds + ' 房 1 廳 ' + baths + ' 衛' + (study ? ' + 書房' : ''),
    beds + ' bed · ' + baths + ' bath' + (study ? ' + study' : ''),
    '寝室 ' + beds + ' 室・浴室 ' + baths + ' 室' + (study ? '＋書斎' : ''),
  )
}

// Only translate built-in captions. Project data and DXF entities stay canonical.
export function label(name: string): string {
  if (!name || current === 'zh') return name
  if (Object.hasOwn(names, name)) return t(name, ...names[name])
  const generated = /^(\d+) 室 1 厅 (\d+) 卫( \+ 书房)? 方案$/.exec(name)
  if (generated) return layoutTitle(+generated[1], +generated[2], !!generated[3]) + t(' 方案',' 方案',' plan',' プラン')
  const numbered = /^(.+)( \d+)$/.exec(name)
  if (numbered) return label(numbered[1]) + numbered[2]
  if (name.endsWith('门') && Object.hasOwn(names, name.slice(0, -1))) {
    return label(name.slice(0, -1)) + t('门','門',' door','のドア')
  }
  return name
}

export function doorLabel(name: string) {
  if (Object.hasOwn(names, name) || !name.endsWith('门')) return label(name)
  return label(name.slice(0, -1)) + t('门','門',' door','のドア')
}

export function localSvg(svg: string) {
  if (current === 'zh') return svg
  return svg.replace(/>([\u4e00-\u9fff]+\d*)<\/text>/g, (_, name: string) => '>' + label(name) + '</text>')
}

export const briefs: [string, ...Translation][] = [
  ['画一套 11.2 米 × 7.6 米的一室一厅，另带书房。','畫一套 11.2 × 7.6 公尺、一房一廳帶書房的格局。','Draw an 11.2 × 7.6 m flat with one bedroom, a living room and a study.','11.2 × 7.6 m で、寝室 1 室、リビングと書斎のある間取り。'],
  ['画一套开间 12 米、进深 8 米的两室一厅，带书房。','畫一套面寬 12 公尺、進深 8 公尺的兩房一廳，附書房。','Draw a 12 × 8 m home with two bedrooms, a living room and a study.','間口 12 m、奥行 8 m。寝室 2 室、リビングと書斎のある間取り。'],
  ['画一套 13.8 米 × 9.3 米的三室一厅两卫。','畫一套 13.8 × 9.3 公尺的三房一廳兩衛。','Draw a 13.8 × 9.3 m home with three bedrooms, one living room and two bathrooms.','13.8 × 9.3 m で、寝室 3 室、リビングと浴室 2 室のある間取り。'],
]

export function localPrompt(text: string): string {
  return briefs.find(brief => brief.includes(text))?.[0] ?? text
}

// Localized at render time so switching language also updates the edit history.
// Leave unrecognized text (especially provider responses) intact.
const replies: Record<string, Translation> = {
  '已打开尺寸图层，导出 DXF 时将保留原生尺寸标注。': ['已開啟尺寸圖層，DXF 會保留原生標註。','Dimensions are visible. DXF export keeps native dimension entities.','寸法レイヤーを表示しました。DXF には寸法オブジェクトを保持します。'],
  '已显示门号与门洞宽度。DXF 保留原生门宽标注。': ['已顯示門號與開口寬度。DXF 會保留門寬標註。','Door IDs and opening widths are visible. DXF keeps door dimensions.','ドア番号と開口幅を表示しました。DXF にも開口幅の寸法を保持します。'],
  '请用工作台的导出菜单下载可编辑的 DXF 图纸。': ['請用匯出選單下載可編輯的 DXF。','Use Export in the studio to download the editable DXF.','作業画面の書き出しメニューから DXF をダウンロードできます。'],
  '请先创建一套户型。': ['請先建立格局。','Create a floor plan first.','間取りを作成してください。'],
  '移动距离不能为零。': ['移動距離不可為零。','Distance must be nonzero.','移動距離に 0 以外の値を入力してください。'],
  '这个值与当前图纸一致，无需修改。': ['數值與目前圖面相同。','The value already matches the drawing.','図面と同じ値です。'],
  '门位和宽度未发生变化。': ['門的位置與寬度未變。','Door position and width are unchanged.','ドアの位置と幅に変更はありません。'],
  '房名限 1 至 8 个字，支持中文、字母、数字、空格和间隔符。': ['房名限 1 至 8 字，支援漢字、英數字、空格和分隔符號。','Use 1–8 characters, including Chinese characters, Latin letters, numbers, spaces or separators.','部屋名は漢字、英数字、空白、区切り記号で 1〜8 文字にしてください。'],
  '房名重复，请区分各房间名称。': ['請為每個房間指定不同名稱。','Give each room a distinct name.','各部屋には異なる名前を付けてください。'],
  '位置超出图纸范围。': ['位置超出圖面範圍。','This position is outside the drawing.','図面の範囲外です。'],
  '家具需留在原房间内，请避开墙体和窗户。': ['家具應留在原房間內，請避開牆窗。','Keep the furniture in its room, clear of walls and windows.','元の部屋の中で壁と窓を避けて配置してください。'],
  '旋转后附近没有足够空间，请先移动家具。': ['旋轉空間不足，請先移動家具。','Move the furniture to make room for rotation.','先に家具を移動して回転するスペースを確保してください。'],
  '请选择可移动的家具。': ['請選擇可移動的家具。','Select movable furniture.','移動できる家具を選択してください。'],
  '请用正数和明确的单位描述尺寸。': ['請用正數並註明尺寸單位。','Use positive values and specify a unit.','正の数と単位を入力してください。'],
  '请一次只调整一扇门或一件家具。': ['一次只能調整一扇門或一件家具。','Adjust one door or piece of furniture at a time.','ドアか家具を一つずつ調整してください。'],
  '请补充要调整的距离或宽度，并写明毫米、厘米或米。': ['請提供距離或寬度，並註明單位。','Specify a distance or width in mm, cm or m.','距離または幅を mm、cm、m で入力してください。'],
  '请补充开间和进深，或提供户型总面积。': ['請提供面寬和進深，或總面積。','Specify width and depth or the total floor area.','間口と奥行き、または総面積を入力してください。'],
  '操作不完整，请明确房间、尺寸和单位后再试。': ['請確認房間、尺寸及單位後再試。','Specify a room, dimensions and units, then try again.','部屋、寸法、単位を確認してください。'],
  '请先接入自己的 API。': ['請先接入自己的 API。','Connect your API first.','先に API に接続してください。'],
  '服务商响应超时，请稍后重试或改用本地自托管服务。': ['服務商回應逾時，請重試或改用自架版。','The provider timed out. Retry or use a self-hosted instance.','応答がタイムアウトしました。再試行するか、セルフホスト版をご利用ください。'],
  '浏览器无法连接服务商，请检查网络和跨域访问（CORS）设置，或改用本地自托管服务。': ['無法連線至服務商。請檢查網路、CORS 設定或使用自架版。','Cannot reach the provider. Check your connection and CORS settings or use a self-hosted instance.','接続できません。ネットワークと CORS 設定を確認するか、セルフホスト版をご利用ください。'],
  '模型未返回有效操作，图纸保持不变。请换个说法重试。': ['模型未傳回有效操作。圖面未變更，請換個說法。','The model returned an invalid action. The drawing is unchanged. Try rephrasing.','モデルの操作が無効です。図面に変更はありません。表現を変えてください。'],
  '请填写有效的 HTTPS 服务地址，不要包含密钥、账号、查询参数或片段。': ['請填寫有效的 HTTPS 服務網址，不含金鑰、帳號、查詢參數或片段。','Enter an HTTPS domain and path without credentials, query strings or fragments.','認証情報やクエリ、フラグメントを含まない HTTPS の接続先を入力してください。'],
  '请只填写 Base URL，去掉结尾的 /chat/completions 或 /models。': ['請只填寫 Base URL，移除結尾的 /chat/completions 或 /models。','Enter only the Base URL. Remove /chat/completions or /models from the end.','末尾の /chat/completions または /models を除いた Base URL を入力してください。'],
  '自定义服务未启用或地址与服务器配置不一致。': ['自訂服務未啟用或網址與伺服器設定不符。','The custom endpoint is disabled or has changed. Reload the page.','カスタム接続先が無効かサーバー設定と一致しません。'],
  '预设服务商不支持自定义地址。': ['預設服務商不支援自訂網址。','You cannot override a preset URL.','プリセットの URL は変更できません。'],
  '服务地址不能包含密钥。': ['服務網址不可包含金鑰。','Keep keys out of the service URL.','URL にキーを含めないでください。'],
  '请在浏览器中使用自定义服务。': ['請在瀏覽器中使用自訂服務。','Use the custom service in a browser.','ブラウザでカスタム接続先を使用してください。'],
  '服务商未接受密钥，请检查服务商、密钥和模型权限。': ['請確認服務商、金鑰及模型權限。','Key rejected. Check the provider, API key and model access.','キーが拒否されました。提供元、API キーとモデル権限を確認してください。'],
  '服务商账户余额不足。可切换到规则模式继续绘图。': ['服務商帳戶餘額不足，可切換至規則模式。','Insufficient API credit. Switch to Rules to continue drawing.','API の残高が不足しています。ルールモードで作図を続けられます。'],
  '服务商请求频率或用量受限，请稍后重试。': ['已達服務商使用限制，請稍後重試。','API limit reached. Please try again later.','API の利用制限に達しました。後でもう一度お試しください。'],
  '未能连接服务商或响应无效，请稍后重试。': ['服務商連線失敗或回應無效，請稍後重試。','Provider unavailable or invalid response. Try again later.','提供元に接続できないか、応答が無効です。後でお試しください。'],
  '浏览器绘图失败，请检查图纸或使用自托管版。': ['瀏覽器繪圖失敗，請檢查圖面或使用自架版。','Drawing failed. Check the file or try a self-hosted instance.','作図できません。図面を確認するか、セルフホスト版をご利用ください。'],
  '绘图组件加载失败，请检查网络后刷新重试。': ['繪圖元件載入失敗，請檢查網路並重新整理。','Drawing tools could not load. Check your connection and reload.','作図ツールを読み込めません。接続を確認して再読み込みしてください。'],
  '无法启动浏览器绘图引擎，请刷新重试。': ['無法啟動繪圖引擎，請重新整理。','Could not start the drawing engine. Reload to retry.','作図エンジンを起動できません。再読み込みしてください。'],
}
const directions: Record<string, Translation> = {
  左: ['左','left','左'], 右: ['右','right','右'], 上: ['上','up','上'], 下: ['下','down','下'],
}

function movement(text: string) {
  if (text === '顺时针旋转 90°') return t(text,'順時針旋轉 90°','90° clockwise','時計回りに 90° 回転')
  if (text === '逆时针旋转 90°') return t(text,'逆時針旋轉 90°','90° counterclockwise','反時計回りに 90° 回転')
  if (text === '旋转 180°') return t(text,'旋轉 180°','180° turn','180° 回転')
  const move = /^向([左右上下])移动? ([\d.]+ mm)$/.exec(text)
  if (move) {
    const dir = t(move[1], ...directions[move[1]])
    return t(text,'向' + dir + '移動 ' + move[2],move[2] + ' ' + dir,dir + 'に ' + move[2] + ' 移動')
  }
  const resize = /^(?:门洞宽度|洞宽)调至 (\d+ mm)$/.exec(text)
  if (resize) return t(text,'開口寬度調至 ' + resize[1],'width set to ' + resize[1],'開口幅を ' + resize[1] + ' に変更')
  return text
}

export function localMessage(text: string): string {
  if (!text || current === 'zh') return text
  if (Object.hasOwn(replies, text)) return t(text, ...replies[text])
  if (Object.hasOwn(names, text)) return label(text)
  if (text.startsWith('没有改动图纸。')) return t('', '圖面未變更。','No changes made. ','図面の変更はありません。') + localMessage(text.slice('没有改动图纸。'.length))
  if (text.startsWith('先画一套户型吧。') || text.startsWith('本地指令支持画户型') || text.startsWith('还原图支持按门号')) {
    return t(text,'請點選下方建議，或用簡體中文輸入規則指令。','Choose a suggestion below or enter a rule in Simplified Chinese.','下の候補を選ぶか、簡体字中国語で指示してください。')
  }
  const created = /^已绘制 (\d+) 室 1 厅 (\d+) 卫(，另带书房)?。外轮廓 (.+? mm)，已标注分间、门窗和房间面积。$/.exec(text)
  if (created) {
    const [, beds, baths, study, size] = created
    const description = layoutTitle(+beds, +baths, !!study)
    return t(text, '已繪製 ' + description + '。外廓 ' + size + '，已標註隔間、門窗及房間面積。',
      'Drew a ' + size + ' plan (' + description + '). Room areas, partitions, doors and windows are dimensioned.',
      description + 'の間取りを作成しました。外形 ' + size + '。各部屋の面積と間仕切り、ドア、窓の寸法を表示しています。')
  }
  const door = /^(.+?) (向[左右]移动 \d+ mm|洞宽调至 \d+ mm)。两侧墙段为 (\d+) 和 (\d+) mm，门洞宽 (\d+) mm。$/.exec(text)
  if (door) {
    const [,name,change,left,right,width] = door
    const info = doorLabel(name) + ' · ' + movement(change)
    return t(text,info + '。兩側牆段為 ' + left + ' 和 ' + right + ' mm，開口寬 ' + width + ' mm。',
      info + '. Wall segments measure ' + left + ' and ' + right + ' mm. Opening width is ' + width + ' mm.',
      info + '。両側の壁は ' + left + ' mm と ' + right + ' mm、開口幅は ' + width + ' mm です。')
  }
  const trace = /^(D\d+) (.+?)。请在双视图核对门扇开启范围，再应用修改。$/.exec(text)
  if (trace) return trace[1] + ' · ' + movement(trace[2]) + t('', '。請核對兩個視圖中的開門範圍後套用。',
    '. Check the door swing in both views before applying.', '。両方のビューで開閉範囲を確認してから適用してください。')
  const item = /^(.+?) (F\d+) 预览已更新，(.+?)。确认后应用修改。$/.exec(text)
  if (item) return label(item[1]) + ' ' + item[2] + ' · ' + item[3].split('，').map(movement).join(' · ') +
    t('','。確認後套用變更。','. Review the preview before applying.','。プレビューを確認して適用してください。')
  const rename = /^将(.+)改名为(.+)。$/.exec(text)
  if (rename) return t(text,'將' + label(rename[1]) + '改名為' + rename[2] + '。','Rename ' + label(rename[1]) + ' to ' + rename[2] + '.',
    label(rename[1]) + 'の名前を「' + rename[2] + '」に変更します。')
  if (/^([^、]+ [\d.]+ 平方米、)*[^、]+ [\d.]+ 平方米。$/.test(text) && !text.startsWith('外轮廓')) {
    return text.slice(0,-1).split('、').map(entry => entry.replace(/^(.+) ([\d.]+) 平方米$/, (_, room, area) => label(room) + ' ' + area + ' m²')).join(' · ')
  }
  const overlap = /^(.+)与(.+)重叠，请换一个位置。$/.exec(text)
  if (overlap) return label(overlap[1]) + ' / ' + label(overlap[2]) + t('', ' 重疊，請換個位置。',' overlap. Try another position.',' が重なっています。位置を変更してください。')
  const block = /^(.+)挡住了门扇开启或通行区，请先调整位置。$/.exec(text)
  if (block) return label(block[1]) + t('', '擋住開門或通行區域，請調整位置。',' blocks the door or passage. Try another position.','が開閉範囲か通路をふさいでいます。位置を変えてください。')
  const range = /^(.+)应为 (\d+) 到 (\d+) 之间的整数。$/.exec(text)
  if (range) {
    const field = range[1].endsWith('的门洞宽度（mm）') ? doorLabel(range[1].split('的门洞')[0]) + ' · ' + label('门洞宽度（mm）') : label(range[1])
    return field + t('', ' 請輸入整數 ', ' requires a whole number in the range ', 'は次の範囲の整数で入力してください ') + range[2] + '–' + range[3]
  }
  const minimum = /^当前分间至少需要 (\d+ mm) 总宽/.exec(text)
  if (minimum) return t(text, '此格局至少需要 ' + minimum[1] + ' 面寬，請加寬或減少房間。',
    'This layout needs at least ' + minimum[1] + ' of width. Widen the plan or use fewer rooms.',
    '間口は ' + minimum[1] + ' 以上必要です。間口を広げるか部屋数を減らしてください。')
  const limit = /^(.+?)超出([左右])侧墙端 (\d+ mm)，未修改图纸。$/.exec(text)
  if (limit) {
    const name = doorLabel(limit[1]), side = t(limit[2], ...directions[limit[2]])
    return t(text, name + '超出' + side + '側牆端 ' + limit[3] + '，圖面未變更。',
      name + ' extends ' + limit[3] + ' beyond the ' + side + ' wall end. No changes made.',
      name + 'が' + side + '端から ' + limit[3] + ' はみ出しています。図面に変更はありません。')
  }
  const clearance = /^(.+?)距([左右])侧墙端仅 (\d+ mm)，模板要求至少留 (\d+ mm)。$/.exec(text)
  if (clearance) {
    const name = doorLabel(clearance[1]), side = t(clearance[2], ...directions[clearance[2]])
    return t(text, name + '距' + side + '側牆端只有 ' + clearance[3] + '，至少須保留 ' + clearance[4] + '。',
      name + ' leaves only ' + clearance[3] + ' on the ' + side + '. Allow at least ' + clearance[4] + '.',
      name + 'の' + side + '側は ' + clearance[3] + ' です。' + clearance[4] + ' 以上確保してください。')
  }
  const bound = /^(D\d+) 已到墙段边界。向([左右上下])最多 (\d+ mm)，向([左右上下])最多 (\d+ mm)。$/.exec(text)
  if (bound) return bound[1] + t('',' 可移動範圍',' · Movement limits',' の移動可能範囲') +
    ' · ' + t(bound[2], ...directions[bound[2]]) + ' ' + bound[3] + ' · ' + t(bound[4], ...directions[bound[4]]) + ' ' + bound[5]
  const doorWidth = /^当前门位支持 (\d+) 至 (\d+) mm 的门宽。$/.exec(text)
  if (doorWidth) return t('', '此處可用門寬 ', 'Door width at this position must be ', 'この位置での開口幅 ') + doorWidth[1] + '–' + doorWidth[2] + ' mm'
  const taken = /^已有名为“(.+)”的房间，请换一个名称。$/.exec(text)
  if (taken) return t(text, '已有房間名為「' + taken[1] + '」，請換一個名稱。',
    'A room named “' + taken[1] + '” already exists. Choose another name.', '「' + taken[1] + '」は使われています。別の名前にしてください。')
  const http = /^(?:服务商请求失败)（(HTTP \d+)）/.exec(text)
  if (http) return http[1] + t('', '，請核對模型名稱及權限。','. Check model name and permissions.','。モデル名と権限を確認してください。')
  return text
}
