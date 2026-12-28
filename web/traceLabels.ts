import { label, locale, localMessage, t } from './i18n'

// Keep server messages in their original form until render so changing the
// language never needs a second file upload or a new AI request.
const messages: Record<string, [string, string, string]> = {
  '请上传不超过 24 MiB 的图片或 PDF，页码从 1 开始。': ['請上傳不超過 24 MiB 的圖片或 PDF，頁碼從 1 開始。', 'Upload an image or PDF up to 24 MiB. Page numbers start at 1.', '画像または PDF は 24 MiB まで、ページ番号は 1 からです。'],
  '页码超出范围。': ['頁碼超出範圍。', 'Page number out of range.', 'ページ番号が範囲外です。'],
  '页面尺寸异常，请改用截图。': ['頁面尺寸異常，請改用螢幕截圖。', 'Invalid page size. Try a screenshot.', 'ページサイズが無効です。スクリーンショットをお試しください。'],
  '无法生成页面图像，请改用单页截图。': ['無法產生頁面影像，請改用單頁截圖。', 'Could not render this page. Try a screenshot of a single page.', 'ページの画像を作成できません。1 ページ分のスクリーンショットをお試しください。'],
  '无法解析 PDF，请先解密或改用单页截图。': ['無法解析 PDF，請先解密或改用單頁截圖。', 'Cannot open this PDF. Unlock it or use a screenshot of one page.', 'PDF を開けません。暗号化を解除するか、1 ページ分のスクリーンショットをお試しください。'],
  '图片只有一页。': ['圖片只有一頁。', 'Images have only one page.', '画像は 1 ページのみです。'],
  '请使用 3200 万像素以内、短边至少 100 像素的图片。': ['請使用 3,200 萬像素以內、短邊至少 100 像素的圖片。', 'Use an image up to 32 megapixels with both sides at least 100 px.', '3,200 万画素以下で短辺が 100 ピクセル以上の画像を使用してください。'],
  '无法解析图片，请使用 PNG、JPEG、WebP 或 PDF 文件。': ['無法解析圖片，請使用 PNG、JPEG、WebP 或 PDF 檔案。', 'Could not read the image. Use PNG, JPEG, WebP or PDF.', '画像を読み取れません。PNG、JPEG、WebP、PDF を使用してください。'],
  '预览生成失败。': ['預覽產生失敗。', 'Could not create a preview.', 'プレビューを作成できません。'],
  '请框选有效的户型范围。': ['請框選有效的格局範圍。', 'Select a valid floor plan area.', '間取りの範囲を正しく選択してください。'],
  '选区太小或过窄，请重新框选单套户型。': ['選區太小或過窄，請重新框選單一格局。', 'The selection is too small or narrow. Select one complete floor plan.', '選択範囲が小さすぎるか狭すぎます。1 戸分の間取りを選び直してください。'],
  '请在图上标定一段已知的水平距离。': ['請在圖上標定一段已知的水平距離。', 'Set the scale using a known horizontal distance.', '既知の水平距離で縮尺を設定してください。'],
  '标定比例超出范围。': ['標定比例超出範圍。', 'Scale out of range.', '縮尺が範囲外です。'],
  '未找到清晰线稿，请框选浅色底或深色底的平面图。': ['找不到清晰線稿，請框選淺色底或深色底的平面圖。', 'No clear lines found. Select a plan on a light or dark background.', '線を判別できません。明るい背景または暗い背景の平面図を選んでください。'],
  '图面细节过多，请先裁掉文字、阴影和照片，只保留单套户型。': ['圖面細節過多，請先裁掉文字、陰影與照片，僅保留單一格局。', 'Too much detail. Crop out text, shadows and photos, keeping only one plan.', '情報が多すぎます。文字、影、写真を除き、1 戸分の間取りだけを選んでください。'],
  '检测到过多圆弧，请缩小到单套房屋。': ['偵測到過多圓弧，請縮小到單一住宅。', 'Too many arcs. Narrow the selection to one home.', '円弧が多すぎます。範囲を 1 戸分に絞ってください。'],
  '门扇字段不完整或包含未知字段。': ['門扇欄位不完整或包含未知欄位。', 'Missing or unknown door fields.', 'ドアの項目に不足または不明な項目があります。'],
  '门扇开启方向无效。': ['門扇開啟方向無效。', 'Invalid door swing direction.', 'ドアの開き方向が無効です。'],
  '门扇识别分数无效。': ['門扇辨識分數無效。', 'Invalid door detection score.', 'ドア検出のスコアが無効です。'],
  '门扇铰点、半径或开启范围超出图面。': ['門扇鉸點、半徑或開啟範圍超出圖面。', 'A door hinge, radius or swing extends beyond the drawing.', 'ドアの蝶番、半径または開閉範囲が図面外です。'],
  '轮廓坐标必须是图面内的整数像素。': ['輪廓座標必須是圖面內的整數像素。', 'Outline coordinates must be whole pixels inside the drawing.', '輪郭座標は図面内の整数ピクセルで指定してください。'],
  '闭合轮廓至少需要三个顶点且面积不能为零。': ['封閉輪廓至少需要三個頂點且面積不可為零。', 'Closed outlines need at least three vertices and a nonzero area.', '閉じた輪郭には 3 個以上の頂点と 0 より大きい面積が必要です。'],
  '图纸字段不完整或包含未知字段。': ['圖面欄位不完整或包含未知欄位。', 'Missing or unknown drawing fields.', '図面の項目に不足または不明な項目があります。'],
  '图面宽高应为 1 至 1400 的整数。': ['圖面寬高應為 1 至 1400 的整數。', 'Drawing width and height must be integers from 1 to 1,400.', '図面の幅と高さは 1 ～ 1,400 の整数にしてください。'],
  '标定比例应为每像素 0 至 10000 毫米。': ['標定比例應為每像素 0 至 10000 毫米。', 'Scale must be between 0 and 10,000 mm per pixel.', '縮尺は 1 ピクセルあたり 0 ～ 10,000 mm にしてください。'],
  '门扇格式无效或超过 64 扇。': ['門扇格式無效或超過 64 扇。', 'Invalid door data or more than 64 doors.', 'ドアの形式が無効か、64 枚を超えています。'],
  '图层不完整或包含未知图层。': ['圖層不完整或包含未知圖層。', 'Missing or unknown layers.', '不足または不明なレイヤーがあります。'],
  '图层轮廓格式无效。': ['圖層輪廓格式無效。', 'Invalid layer outline format.', 'レイヤーの輪郭形式が無効です。'],
  '多边形缺少外轮廓。': ['多邊形缺少外輪廓。', 'A polygon is missing its outer boundary.', '多角形に外周がありません。'],
  '轮廓超过 3000 个，请缩小识别范围。': ['輪廓超過 3000 個，請縮小辨識範圍。', 'More than 3,000 outlines. Select a smaller area.', '輪郭が 3,000 個を超えています。範囲を狭めてください。'],
  '轮廓需要至少三对坐标。': ['輪廓需要至少三對座標。', 'Each outline needs at least three coordinate pairs.', '輪郭には少なくとも 3 組の座標が必要です。'],
  '轮廓顶点超过 30000 个，请缩小识别范围。': ['輪廓頂點超過 30000 個，請縮小辨識範圍。', 'More than 30,000 outline vertices. Select a smaller area.', '輪郭の頂点が 30,000 個を超えています。範囲を狭めてください。'],
  '孔洞超出外轮廓范围。': ['孔洞超出外輪廓範圍。', 'A hole extends outside the outer boundary.', '穴が外周からはみ出しています。'],
  '图面没有可导出的轮廓或门扇。': ['圖面沒有可匯出的輪廓或門扇。', 'No outlines or doors to export.', '書き出せる輪郭やドアがありません。'],
  '请先用已知水平尺寸校准原图，再进入三维工作台。': ['請先用已知水平尺寸校正原圖，再進入 3D 工作區。', 'Set the scale with a known horizontal dimension before opening the 3D studio.', '3D ワークスペースを開く前に、既知の水平寸法で縮尺を設定してください。'],
  '当前比例不适合单套住宅，检查校准值是否为毫米。': ['目前比例不適合單一住宅，請確認校正值是否為毫米。', 'This scale is unusual for one home. Check that your measurement is in millimetres.', '1 戸分としては縮尺が不自然です。入力値の単位が mm か確認してください。'],
  '没有得到清晰、连续的墙体。请重新框选单套户型并核对墙体图层。': ['未取得清晰、連續的牆體。請重新框選單一格局並核對牆體圖層。', 'No continuous walls found. Select one home and review the wall layer.', '連続した壁を検出できません。1 戸分を選び直し、壁のレイヤーを確認してください。'],
  '墙体': ['牆體', 'Walls', '壁'],
  '窗线': ['窗線', 'Windows', '窓'],
  '门与开启线': ['門與開啟線', 'Doors & swings', 'ドアと開閉線'],
  '细部线条': ['細部線條', 'Details', '細部線'],
  '正在读取图纸': ['正在讀取圖面', 'Loading drawing', '図面を読み込み中'],
  '正在用 AI 还原选区': ['正在用 AI 還原選區', 'Tracing the selection with AI', 'AI で選択範囲をトレース中'],
  '正在提取图纸线条': ['正在擷取圖面線條', 'Tracing lines', '線を抽出中'],
  '正在按原图构建墙体和门窗': ['正在依原圖建立牆體與門窗', 'Building walls, doors and windows', '壁・ドア・窓を作成中'],
  '正在生成 DXF': ['正在產生 DXF', 'Creating DXF', 'DXF を作成中'],
  '没选中轮廓，请放大后点击线条。': ['未選到輪廓，請放大後點選線條。', 'No outline selected. Zoom in and select a line. ', '輪郭が選択されていません。拡大して線を選んでください。'],
  '已在所选图层。': ['已在所選圖層。', 'Already on this layer. ', 'すでにこのレイヤーにあります。'],
  '已撤销上一次修正。': ['已復原上一次修正。', 'Last edit undone. ', '直前の修正を取り消しました。'],
  '进入 3D 工作台前，请填写整个选框的实际宽度，或返回选区使用两点校准。': ['進入 3D 工作區前，請填入整個選框的實際寬度，或返回選區使用兩點校正。', 'Before opening the 3D studio, enter the full selection width or go back and set the scale using two points.', '3D ワークスペースを開くには、枠全体の実際の幅を入力するか、範囲選択に戻って 2 点で縮尺を設定してください。'],
  '图片和 PDF 请控制在 24 MiB 以内。': ['圖片與 PDF 請控制在 24 MiB 以內。', 'Choose an image or PDF up to 24 MiB.', '画像と PDF は 24 MiB までです。'],
  '请选择图片、PDF 或不超过 4 MiB 的文本 DXF。': ['請選擇圖片、PDF 或不超過 4 MiB 的文字 DXF。', 'Choose an image, a PDF or a text DXF up to 4 MiB.', '画像、PDF、または 4 MiB 以下のテキスト DXF を選んでください。'],
  'DXF 内容过于复杂，请导出简化的单层平面图。': ['DXF 內容過於複雜，請匯出簡化的單層平面圖。', 'This DXF is too complex. Export a simplified plan of one floor.', 'DXF が複雑すぎます。簡略化した 1 階分の平面図を書き出してください。'],
  'DXF 文件不完整，缺少结束标记。': ['DXF 檔案不完整，缺少結束標記。', 'The DXF is incomplete. The end marker is missing.', 'DXF が不完全です。終端記号がありません。'],
  'DXF 文件头无效。': ['DXF 檔頭無效。', 'Invalid DXF header.', 'DXF ヘッダーが無効です。'],
  '请上传大小不超过 4 MiB 的文本 DXF。': ['請上傳不超過 4 MiB 的文字 DXF。', 'Upload a text DXF up to 4 MiB.', '4 MiB 以下のテキスト DXF をアップロードしてください。'],
  '请上传文本格式 DXF 文件，不支持 DWG 或二进制 DXF。': ['請上傳文字格式 DXF，不支援 DWG 或二進位 DXF。', 'Upload a text DXF. DWG and binary DXF are unsupported.', 'テキスト DXF をアップロードしてください。DWG とバイナリ DXF は非対応です。'],
  '无法解析参考图，请上传完整的文本 DXF，且模型空间含有效图元。': ['無法解析參考圖，請上傳完整的文字 DXF，且模型空間含有效圖元。', 'Could not read the plan. Upload a complete text DXF with valid model-space entities.', '図面を読み取れません。モデル空間に有効な図形がある完全なテキスト DXF をアップロードしてください。'],
  '图纸单位未知': ['圖面單位未知', 'Drawing units unknown', '図面単位が不明です'],
  '的墙体外包与尺寸链一致': ['牆體外緣與尺寸鏈一致', 'wall extents match the dimension chain', '壁外形と寸法列が一致'],
  '依据墙体外包': ['依據牆體外緣', 'from wall extents', '壁外形から算出'],
  '依据尺寸链': ['依據尺寸鏈', 'from the dimension chain', '寸法列から算出'],
  '证据冲突': ['資料衝突', 'conflicting measurements', '寸法が不一致'],
  '证据不足': ['資料不足', 'insufficient measurements', '寸法情報が不足'],
  '尺寸过小': ['尺寸過小', 'too small', '寸法が小さすぎます'],
  '未声明可换算的绘图单位，请手动填写毫米尺寸。': ['未指定可換算的繪圖單位，請手動填入毫米尺寸。', 'No usable drawing units. Enter the dimensions in millimetres.', '変換可能な単位が未設定です。寸法を mm で入力してください。'],
  '参考图含阳台，外包尺寸可能包含外挑部分，请核对主体尺寸。': ['參考圖含陽台，外緣尺寸可能包含外挑部分，請核對主體尺寸。', 'A balcony may extend beyond the main walls. Verify the main dimensions.', 'バルコニーの張り出しが含まれる可能性があります。本体の寸法を確認してください。'],
  '房间数超出当前模板范围，请先核对是否包含多个户型或楼层。': ['房間數超出目前範本範圍，請先確認是否包含多個格局或樓層。', 'Too many rooms for this template. Check for multiple units or floors.', '部屋数がテンプレートの上限を超えています。複数の住戸や階が含まれていないか確認してください。'],
  '房名仅展示前 32 项，请确认是否为单层户型。': ['房名僅顯示前 32 項，請確認是否為單層格局。', 'Showing the first 32 room names. Check that the drawing shows one floor.', '部屋名は先頭の 32 件のみ表示します。1 階分の図面か確認してください。'],
  '图元过多，请缩小选区或上传更清晰的线稿。': ['圖元過多，請縮小選區或上傳更清晰的線稿。', 'Too many entities. Select a smaller area or upload a clearer line drawing.', '図形が多すぎます。範囲を狭めるか、鮮明な線画をアップロードしてください。'],
  '未找到可还原的墙线，请重新框选。': ['找不到可還原的牆線，請重新框選。', 'No wall lines found. Select the area again.', '壁線が見つかりません。範囲を選び直してください。'],
  '未发现成组平行线，仅提取原图轮廓，未调用模型。': ['未發現成組平行線，僅擷取原圖輪廓，未呼叫模型。', 'No groups of parallel lines found. Only outlines were traced. The model was not called.', '平行線の組が見つからず、輪郭のみを抽出しました。モデルは使用していません。'],
  '门按直角开启弧计数，其余为线稿轮廓数。请复核窗框、栏杆与设备线。': ['門依直角開啟弧計數，其餘為線稿輪廓數。請複核窗框、欄杆與設備線。', 'Doors are counted by 90° swing arcs. Other counts show outlines. Review window frames, railings and fixtures.', 'ドアは 90 度の開閉弧、ほかは輪郭の数です。窓枠、手すり、設備の線を確認してください。'],
}

function spanName(text: string) {
  if (text === '总宽') return t(text, '總寬', 'Width', '幅')
  if (text === '进深') return t(text, '進深', 'Depth', '奥行き')
  return t(text, '總寬與進深', 'Width and depth', '幅と奥行き')
}

function basis(source: string): string {
  const axes = /^(总宽和进深|总宽|进深)(.+)$/.exec(source)
  if (!axes) return traceMessage(source)
  return spanName(axes[1]) + t('', ' · ', ' · ', ' · ') + traceMessage(axes[2])
}

export function traceMessage(text: string): string {
  if (!text || locale() === 'zh') return text
  if (Object.hasOwn(messages, text)) return t(text, ...messages[text])

  const page = /^正在读取第 (\d+) 页$/.exec(text)?.[1]
  if (page) return t(text, `正在讀取第 ${page} 頁`, `Loading page ${page}`, `${page} ページ目を読み込み中`)
  const limit = /^文件不能超过 (\d+) MiB。$/.exec(text)?.[1]
  if (limit) return t(text, `檔案不能超過 ${limit} MiB。`, `Maximum file size is ${limit} MiB.`, `ファイルは ${limit} MiB までです。`)
  const moved = /^已移入(墙体|窗线|细部线条)。$/.exec(text)
  if (moved) {
    const layer = traceMessage(moved[1])
    return t(text, `已移入${layer}。`, `Moved to ${layer}. `, `「${layer}」に移動しました。`)
  }
  const count = /^视觉模型分层 (\d+\/\d+) 组候选线。/.exec(text)?.[1]
  if (count) return t(text,
    `視覺模型已將 ${count} 組候選線分層，其餘沿用圖形規則。`,
    `The vision model classified ${count} line groups. Drawing rules handled the rest.`,
    `画像モデルが候補のうち ${count} 組を分類しました。残りは図形のルールで分類しています。`,
  )
  const suffix = '。房间以模型空间文字为准，不展开图块。'
  if (text.endsWith(suffix)) {
    return text.slice(0, -suffix.length).split('，').map(basis).join(' / ') + t(suffix,
      '。房間依模型空間文字判斷，不展開圖塊。',
      '. Room counts use model-space text only. Blocks are not expanded.',
      '。部屋数はモデル空間の文字から判定します。ブロックは展開しません。',
    )
  }
  const missing = /^未识别到(.+)标签，请手动确认。$/.exec(text)?.[1]
  if (missing) {
    const rooms = missing.split('、').map(label).join(t('、', '、', ', ', '、'))
    return t(text, `未辨識到${rooms}標籤，請手動確認。`, `Missing labels for ${rooms}. Check these manually.`, `${rooms} のラベルが見つかりません。手動で確認してください。`)
  }
  const span = /^(总宽|进深)(.+)$/.exec(text)
  if (span) {
    const axis = spanName(span[1])
    switch (span[2]) {
      case '的尺寸链超出墙体范围，需手动确认。':
        return t(text, `${axis}的尺寸鏈超出牆體範圍，請手動確認。`, `${axis} exceeds the wall extents. Check the dimension chain.`, `${axis}の寸法列が壁の範囲を超えています。確認してください。`)
      case '仅依据墙体外包，缺少完整尺寸链复核。':
        return t(text, `${axis}僅依據牆體外緣，缺少完整尺寸鏈複核。`, `${axis} is based on wall extents only. The dimension chain is incomplete.`, `${axis}は壁外形のみから算出しました。確認に必要な寸法列が不足しています。`)
      case '仅依据尺寸链，请确认标注覆盖整个户型。':
        return t(text, `${axis}僅依據尺寸鏈，請確認標註涵蓋整個格局。`, `${axis} uses dimensions only. Check that they span the entire plan.`, `${axis}は寸法列のみから算出しました。間取り全体が対象か確認してください。`)
    }
  }
  const unknown = /^未找到可确认(总宽|进深)的墙体或连续尺寸链。$/.exec(text)
  if (unknown) {
    const axis = spanName(unknown[1])
    return t(text, `找不到可確認${axis}的牆體或連續尺寸鏈。`, `${axis} could not be verified from walls or dimension chains.`, `壁や寸法列から${axis}を確認できませんでした。`)
  }
  return localMessage(text)
}
