import { useState } from 'react'
import { ArrowRight, ArrowLeft, ArrowUp, ArrowDown, Check, MoveHorizontal, PencilLine, RotateCcw, RotateCw, X } from 'lucide-react'
import { type Command, type Door, type Room, type Plan, type FurniturePlacement, type FitMove, sample } from './core'
import { doorLabel, label, t } from './i18n'
import { Dialog } from './shared'

export function Params({ close, submit }: { close: () => void; submit: (cmd: Command) => void }) {
  const [data, update] = useState({ ...sample, bedrooms: 2, width: 12000, depth: 8000, study: false })
  return (
    <Dialog title={t('按尺寸绘制', '依尺寸繪製', 'Draw to size', '寸法を指定して作図')} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit({ op: 'create', ...data })
          close()
        }}
      >
        <p className="muted">{t('单层住宅，含客餐厅和厨房。尺寸单位为毫米。', '單層住宅，含客餐廳和廚房。尺寸單位為毫米。', 'Single floor with a living and dining area and kitchen. Enter dimensions in millimetres.', 'リビング・ダイニングとキッチンを含む平屋です。寸法はミリ単位で入力してください。')}</p>
        <div className="pair">
          <label>
            {t('总开间', '總面寬', 'Overall width', '間口')}
            <input
              type="number"
              min={6500}
              max={24000}
              required
              value={data.width || ''}
              onChange={(e) => update({ ...data, width: +e.target.value })}
            />
          </label>
          <label>
            {t('进深', '進深', 'Depth', '奥行き')}
            <input
              type="number"
              min={5600}
              max={18000}
              required
              value={data.depth || ''}
              onChange={(e) => update({ ...data, depth: +e.target.value })}
            />
          </label>
          <label>
            {t('卧室', '臥室', 'Bedrooms', '寝室')}
            <select
              value={data.bedrooms}
              onChange={(e) => update({ ...data, bedrooms: +e.target.value })}
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}{t(' 间', ' 間', '', ' 室')}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('卫生间', '衛浴', 'Bathrooms', '浴室・トイレ')}
            <select
              value={data.bathrooms}
              onChange={(e) => update({ ...data, bathrooms: +e.target.value })}
            >
              {[1, 2].map((n) => (
                <option key={n} value={n}>
                  {n}{t(' 间', ' 間', '', ' 室')}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={data.study}
            onChange={(e) => update({ ...data, study: e.target.checked })}
          />
          {t('另设一间书房', '另設一間書房', 'Add a study', '書斎を追加')}
        </label>
        <div className="buttons">
          <button className="primary" type="submit">
            {t('绘制平面图', '繪製平面圖', 'Draw floor plan', '平面図を作成')}
            <ArrowRight />
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function Inspector({
  door,
  room,
  edit,
  select,
  busy,
}: {
  door?: Door
  room?: Room
  edit: (op: Command) => void
  select: (id?: string) => void
  busy: boolean
}) {
  const [tab, change] = useState('move')
  const vertical = door?.axis === 'y'
  const trace = !!door?.thick
  const [delta, setDelta] = useState(trace ? String(Math.min(300,Math.max(1,door!.left,door!.right))) : '300')
  const [right, dir] = useState(!trace || door!.right >= door!.left)
  const [width, setWidth] = useState(String(door?.width))
  const [newName, setName] = useState<string>()
  const name = newName ?? label(room?.name || '')
  if (!door && !room) return null
  return (
    <div className="inspector">
      <div className="ins-head">
        <b>
          {door ? doorLabel(door.name) : label(room?.name || '')} <small>{door?.id || room?.id}</small>
        </b>
        <button onClick={() => select()} aria-label={t('取消选择', '取消選取', 'Deselect', '選択を解除')}>
          <X />
        </button>
      </div>
      {door ? (
        <>
          <div className="line-segments">
            <span>{vertical ? t('上段', '上段', 'Above', '上側') : t('左段', '左段', 'Left', '左側')} {door.left}</span>
            <span>{t('门宽', '門寬', 'Width', '開口幅')} {door.width}</span>
            <span>{vertical ? t('下段', '下段', 'Below', '下側') : t('右段', '右段', 'Right', '右側')} {door.right}</span>
          </div>
          <div className="mini-tabs">
            <button className={tab === 'move' ? 'on' : ''} onClick={() => change('move')}>
              {t('移动门位', '移動門位', 'Move door', 'ドアを移動')}
            </button>
            <button className={tab === 'width' ? 'on' : ''} onClick={() => change('width')}>
              {t('改门宽', '變更門寬', 'Resize door', '開口幅を変更')}
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              edit(
                tab === 'move'
                  ? { op: 'move_door', target: door.id, delta: (right ? 1 : -1) * Number(delta) }
                  : { op: 'resize_door', target: door.id, width: Number(width) },
              )
            }}
          >
            {tab === 'move' ? (
              <>
                <button
                  type="button"
                  className={right ? '' : 'on'}
                  aria-label={vertical ? t('向上', '向上', 'Move up', '上へ') : t('向左', '向左', 'Move left', '左へ')}
                  onClick={() => dir(false)}
                >
                  {vertical ? <ArrowUp /> : <ArrowLeft />}
                </button>
                <button
                  type="button"
                  className={right ? 'on' : ''}
                  aria-label={vertical ? t('向下', '向下', 'Move down', '下へ') : t('向右', '向右', 'Move right', '右へ')}
                  onClick={() => dir(true)}
                >
                  {vertical ? <ArrowDown /> : <ArrowRight />}
                </button>
                <input
                  type="number"
                  aria-label={t('移动距离', '移動距離', 'Move distance', '移動距離')}
                  min={1}
                  required
                  value={delta}
                  onChange={(e) => setDelta(e.target.value)}
                />
              </>
            ) : (
              <input
                type="number"
                aria-label={t('门洞宽', '門洞寬', 'Opening width', '開口幅')}
                min={600}
                required
                max={door.maxWidth}
                value={width}
                onChange={(e) => setWidth(e.target.value)}
              />
            )}
            <span>mm</span>
            <button type="submit" disabled={busy} className="primary">
              {t('预览', '預覽', 'Preview', 'プレビュー')}
            </button>
          </form>
        </>
      ) : (
        room && (
          <>
            <p className="muted">
              {room.w} × {room.h} mm　·　{room.area.toFixed(2)} m²
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                edit({ op: 'rename_room', target: room.id, name })
              }}
            >
              <input
                maxLength={newName === undefined ? Math.max(name.length, 8) : 8}
                aria-label={t('房间名', '房間名稱', 'Room name', '部屋名')}
                value={name}
                required
                onChange={(e) => setName(e.target.value)}
              />
              <button type="submit" disabled={busy || name === label(room.name) || name === room.name} className="primary">
                <PencilLine />
                {t('改名', '重新命名', 'Rename', '名前を変更')}
              </button>
            </form>
            <button className="subtle-link" onClick={() => select('D' + room.id.slice(1))}>
              <MoveHorizontal />
              {t('调整对应门洞', '調整對應門洞', 'Adjust this room’s door', 'この部屋のドアを調整')}
            </button>
          </>
        )
      )}
    </div>
  )
}

function offset(dx: number, dz: number) {
  return [
    dx && (dx > 0 ? t('右移 ', '右移 ', 'Right ', '右に ') : t('左移 ', '左移 ', 'Left ', '左に ')) + Math.abs(dx) + ' mm',
    dz && (dz > 0 ? t('下移 ', '下移 ', 'Down ', '下に ') : t('上移 ', '上移 ', 'Up ', '上に ')) + Math.abs(dz) + ' mm',
  ].filter(Boolean).join(' · ')
}

export function FurnitureInspector({ item, move, busy, clear, edit }: {
  item: FurniturePlacement
  move?: FitMove
  busy: boolean
  clear: () => void
  edit: (cmd: Command) => void
}) {
  const rotate = (turns: 1 | -1 | 2) => edit({ op: 'rotate_furniture', target: item.id!, turns })
  return (
    <div className="inspector fit-inspector">
      <div className="ins-head">
        <b>{label(item.name || '家具')}　<small>{item.id}</small></b>
        <span>{move ? offset(move.dx, move.dz) : item.w + ' × ' + item.d + ' mm'}</span>
        <button aria-label={t('取消选择', '取消選取', 'Deselect', '選択を解除')} onClick={clear}><X /></button>
      </div>
      <div className="fit-actions">
        <button disabled={busy} aria-label={t('逆时针旋转 90 度', '逆時針旋轉 90 度', 'Rotate 90° counterclockwise', '反時計回りに90度回転')} onClick={() => rotate(-1)}><RotateCcw />{t('左转 90°', '左轉 90°', 'Left 90°', '左へ 90°')}</button>
        <button disabled={busy} aria-label={t('顺时针旋转 90 度', '順時針旋轉 90 度', 'Rotate 90° clockwise', '時計回りに90度回転')} onClick={() => rotate(1)}><RotateCw />{t('右转 90°', '右轉 90°', 'Right 90°', '右へ 90°')}</button>
        <button disabled={busy} onClick={() => rotate(2)}>{t('调头 180°', '轉向 180°', 'Turn 180°', '180° 回転')}</button>
      </div>
    </div>
  )
}

function fitChanges(before: FurniturePlacement[], after: FurniturePlacement[]) {
  const notes = new Set<string>()
  for (const a of before) {
    const b = after.find((v) => v.room === a.room && v.kind === a.kind)
    const name = label(a.name || '家具')
    if (!b) notes.add(name + t('空间不足，已移除', '空間不足，已移除', ' removed due to limited space', 'はスペース不足のため削除'))
    else if (a.x !== b.x || a.z !== b.z || a.w !== b.w || a.d !== b.d || a.turn !== b.turn)
      notes.add(name + t('已避让门洞', '已避開門洞', ' moved clear of the doorway', 'は開口部を避けて移動'))
  }
  for (const b of after) {
    if (!before.some((a) => a.room === b.room && a.kind === b.kind))
      notes.add(label(b.name || '家具') + t('已恢复', '已還原', ' restored', 'を元の位置に戻しました'))
  }
  return [...notes].join(t('，', '，', ', ', '、'))
}

export function Review({
  before,
  next,
  furnishing,
  accept,
  discard,
  cmd,
  count,
}: {
  before: Plan
  next: Plan
  furnishing?: [FurniturePlacement[], FurniturePlacement[]]
  accept: () => void
  discard: () => void
  cmd: Command
  count?: number
}) {
  const prev = 'target' in cmd && before.doors.find((d) => d.id === cmd.target)
  const after = 'target' in cmd && next.doors.find((d) => d.id === cmd.target)
  const fitChange = cmd.op === 'move_furniture' || cmd.op === 'rotate_furniture'
  const item = fitChange && before.furniture?.find((v) => v.id === cmd.target)
  const target = fitChange && next.furniture?.find((v) => v.id === cmd.target)
  const note = !fitChange && furnishing && fitChanges(...furnishing)
  const delta = item && target && offset(
    target.x - item.x + (target.w! - item.w!) / 2,
    target.z - item.z + (target.d! - item.d!) / 2,
  )
  return (
    <div className="review">
      <div className="ins-head">
        <b>{item ? label(item.name || '家具') + ' · ' + item.id : cmd.op === 'create' ? t('重新布局', '重新配置', 'New layout', '再配置') : t('复核变更', '檢查變更', 'Review changes', '変更を確認')}</b>
        {item ? <span>{t('家具调整', '家具調整', 'Furniture', '家具の調整')}</span> : count !== undefined && <span>{count}{t(' 个图元变化', ' 個圖元變更', count === 1 ? ' entity changed' : ' entities changed', ' 要素を変更')}</span>}
      </div>
      {item && target ? (
        <p>
          {cmd.op === 'rotate_furniture' && (cmd.turns === 2 ? t('旋转 180°', '旋轉 180°', 'Rotate 180°', '180° 回転') : cmd.turns > 0 ? t('顺时针旋转 90°', '順時針旋轉 90°', 'Rotate 90° clockwise', '時計回りに90°回転') : t('逆时针旋转 90°', '逆時針旋轉 90°', 'Rotate 90° counterclockwise', '反時計回りに90°回転'))}
          {cmd.op === 'rotate_furniture' && delta && t('，为避让障碍调整中心位置，', '，為避開障礙物調整中心位置，', '. To clear obstacles, shift the centre · ', '。障害物を避けるため中心を移動 · ')}
          {delta}
        </p>
      ) : prev && after ? (
        <div className="changes">
          {(['left', 'width', 'right'] as const).map((k, i) => (
            <div key={k}>
              <small>{(prev.axis === 'y' ? [t('上墙段', '上牆段', 'Above', '上側の壁'), t('门洞宽', '門洞寬', 'Opening', '開口幅'), t('下墙段', '下牆段', 'Below', '下側の壁')] : [t('左墙段', '左牆段', 'Left wall', '左側の壁'), t('门洞宽', '門洞寬', 'Opening', '開口幅'), t('右墙段', '右牆段', 'Right wall', '右側の壁')])[i]} · mm</small>
              <div>
                {prev[k]} <span>→</span> <b>{after[k]}</b>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p>
          {cmd.op === 'create'
            ? t('将生成新的户型版本，可撤销回原图。', '將產生新的格局版本，可復原至原圖。', 'This creates a new revision. Undo to return to the original.', '新しいバージョンを作成します。元に戻すと変更前の図面に戻れます。')
            : t('仅更新房间名称，几何尺寸保持不变。', '僅更新房間名稱，幾何尺寸保持不變。', 'Only the room name changes. Dimensions stay the same.', '部屋名だけを変更します。寸法は変わりません。')}
        </p>
      )}
      {note && <p>{t('示意布置', '配置示意', 'Suggested layout', '家具配置例')} · {note}</p>}
      <div className="buttons">
        <button className="outline" onClick={discard}>
          {t('放弃', '捨棄', 'Discard', '破棄')}
        </button>
        <button className="primary" onClick={accept}>
          <Check />
          {t('应用修改', '套用修改', 'Apply changes', '変更を適用')}
        </button>
      </div>
    </div>
  )
}
