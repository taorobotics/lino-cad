import type { Door, Plan } from './core'
import { briefs, doorLabel, localMessage, t } from './i18n'

// A clicked suggestion has an exact local-parser equivalent. Never translate
// edited text, arbitrary chat messages or user-defined room names.
export function studioSuggestions(plan?: Plan, door?: Door) {
  const choices: { text: string; intent: string }[] = []
  function add(zh: string, tw: string, en: string, ja: string) {
    choices.push({ intent: zh, text: t(zh, tw, en, ja) })
  }
  if (!plan) {
    add(...briefs[1])
    add('画一套 110 平米的三室一厅两卫', '畫一套 110 平方公尺的三房一廳兩衛',
      'Draw a 110 m² home with 3 bedrooms, a living room and 2 baths',
      '110 m²で寝室3室、リビング、浴室2室の間取りを作成')
    return choices
  }
  if (plan.kind === 'trace') {
    const d = door || plan.doors.find(d => Math.max(d.left, d.right) >= 250) || plan.doors[0]
    if (d) {
      const distance = Math.floor(Math.min(300, Math.max(d.left, d.right)) / 50) * 50
      const positive = d.left < d.right
      const dir = d.axis === 'y' ? (positive ? '下' : '上') : (positive ? '右' : '左')
      const en = { 上: 'up', 下: 'down', 左: 'left', 右: 'right' }[dir]
      if (distance) {
        add(d.id + ' 向' + dir + '移 ' + distance + ' 毫米',
          d.id + ' 向' + dir + '移 ' + distance + ' 毫米',
          'Move ' + d.id + ' ' + distance + ' mm ' + en,
          d.id + ' を' + dir + 'に ' + distance + ' mm 移動')
      } else {
        add(d.id + ' 门洞宽度是多少？', d.id + ' 的門洞寬度是多少？',
          'How wide is ' + d.id + '?', d.id + ' の開口幅は？')
      }
    }
    if (plan.furniture?.some(f => f.kind === 'sofa')) {
      add('沙发旋转 180 度', '沙發旋轉 180 度', 'Rotate the sofa 180°', 'ソファを180°回転')
    } else if (d) {
      const w = Math.min(d.maxWidth, d.width > 760 ? 750 : 800)
      if (w && w !== d.width) {
        add(d.id + ' 门宽改为 ' + w + ' 毫米', d.id + ' 門寬改為 ' + w + ' 毫米',
          'Set ' + d.id + ' width to ' + w + ' mm', d.id + ' の開口幅を ' + w + ' mm に変更')
      }
    }
  } else {
    const d = door || plan.doors.find(d => d.name === '书房门') || plan.doors[1] || plan.doors[0]
    if (d) {
      const name = doorLabel(d.name)
      add(d.name + '向右移 200 毫米', name + '向右移 200 毫米',
        'Move ' + name + ' 200 mm right', name + 'を右に 200 mm 移動')
    }
    add('各房间的面积是多少？', '各房間的面積是多少？', 'Show room areas', '各部屋の面積は？')
  }
  add('显示全部标注', '顯示所有標註', 'Show all dimensions', 'すべての寸法を表示')
  return choices
}

export function studioMessage(message: string) {
  const applied = /^已应用到 (R\d+)，可以继续修改。$/.exec(message)
  if (applied) {
    const rev = applied[1]
    return t(message, '已套用至 ' + rev + '，可以繼續修改。', 'Applied to ' + rev + '. You can keep editing.',
      rev + ' に適用しました。続けて編集できます。')
  }
  if (message === '已放弃这次修改，保留原图。')
    return t(message, '已捨棄這次修改，保留原圖。', 'Changes discarded. The original is intact.', '変更を破棄し、元の図面を保持しました。')
  if (message === '已停止，原图保持不变。')
    return t(message, '已停止，原圖保持不變。', 'Stopped. The drawing is unchanged.', '停止しました。図面は変更されていません。')
  return localMessage(message)
}
