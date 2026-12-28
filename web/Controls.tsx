import { useState } from 'react'
import { ArrowRight, ArrowLeft, ArrowUp, ArrowDown, Check, MoveHorizontal, PencilLine, RotateCcw, RotateCw, X } from 'lucide-react'
import { type Command, type Door, type Room, type Plan, type FurniturePlacement, type FitMove, sample } from './core'
import { Dialog } from './shared'

export function Params({ close, submit }: { close: () => void; submit: (cmd: Command) => void }) {
  const [data, update] = useState({ ...sample, bedrooms: 2, width: 12000, depth: 8000, study: false })
  return (
    <Dialog title="按尺寸绘制" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit({ op: 'create', ...data })
          close()
        }}
      >
        <p className="muted">单层住宅，含客餐厅和厨房。尺寸单位为毫米。</p>
        <div className="pair">
          <label>
            总开间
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
            进深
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
            卧室
            <select
              value={data.bedrooms}
              onChange={(e) => update({ ...data, bedrooms: +e.target.value })}
            >
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n} 间
                </option>
              ))}
            </select>
          </label>
          <label>
            卫生间
            <select
              value={data.bathrooms}
              onChange={(e) => update({ ...data, bathrooms: +e.target.value })}
            >
              {[1, 2].map((n) => (
                <option key={n} value={n}>
                  {n} 间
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
          另设一间书房
        </label>
        <div className="buttons">
          <button className="primary" type="submit">
            绘制平面图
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
  const [name, setName] = useState(room?.name || '')
  if (!door && !room) return null
  return (
    <div className="inspector">
      <div className="ins-head">
        <b>
          {door?.name || room?.name} <small>{door?.id || room?.id}</small>
        </b>
        <button onClick={() => select()} aria-label="取消选择">
          <X />
        </button>
      </div>
      {door ? (
        <>
          <div className="line-segments">
            <span>{vertical ? '上段' : '左段'} {door.left}</span>
            <span>门宽 {door.width}</span>
            <span>{vertical ? '下段' : '右段'} {door.right}</span>
          </div>
          <div className="mini-tabs">
            <button className={tab === 'move' ? 'on' : ''} onClick={() => change('move')}>
              移动门位
            </button>
            <button className={tab === 'width' ? 'on' : ''} onClick={() => change('width')}>
              改门宽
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
                  aria-label={vertical ? '向上' : '向左'}
                  onClick={() => dir(false)}
                >
                  {vertical ? <ArrowUp /> : <ArrowLeft />}
                </button>
                <button
                  type="button"
                  className={right ? 'on' : ''}
                  aria-label={vertical ? '向下' : '向右'}
                  onClick={() => dir(true)}
                >
                  {vertical ? <ArrowDown /> : <ArrowRight />}
                </button>
                <input
                  type="number"
                  aria-label="移动距离"
                  min={1}
                  required
                  value={delta}
                  onChange={(e) => setDelta(e.target.value)}
                />
              </>
            ) : (
              <input
                type="number"
                aria-label="门洞宽"
                min={600}
                required
                max={door.maxWidth}
                value={width}
                onChange={(e) => setWidth(e.target.value)}
              />
            )}
            <span>mm</span>
            <button type="submit" disabled={busy} className="primary">
              预览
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
                maxLength={8}
                aria-label="房间名"
                value={name}
                required
                onChange={(e) => setName(e.target.value)}
              />
              <button type="submit" disabled={busy || name === room.name} className="primary">
                <PencilLine />
                改名
              </button>
            </form>
            <button className="subtle-link" onClick={() => select('D' + room.id.slice(1))}>
              <MoveHorizontal />
              调整对应门洞
            </button>
          </>
        )
      )}
    </div>
  )
}

function offset(dx: number, dz: number) {
  return [
    dx && (dx > 0 ? '右移 ' : '左移 ') + Math.abs(dx) + ' mm',
    dz && (dz > 0 ? '下移 ' : '上移 ') + Math.abs(dz) + ' mm',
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
        <b>{item.name}　<small>{item.id}</small></b>
        <span>{move ? offset(move.dx, move.dz) : item.w + ' × ' + item.d + ' mm'}</span>
        <button aria-label="取消选择" onClick={clear}><X /></button>
      </div>
      <div className="fit-actions">
        <button disabled={busy} aria-label="逆时针旋转 90 度" onClick={() => rotate(-1)}><RotateCcw />左转 90°</button>
        <button disabled={busy} aria-label="顺时针旋转 90 度" onClick={() => rotate(1)}><RotateCw />右转 90°</button>
        <button disabled={busy} onClick={() => rotate(2)}>调头 180°</button>
      </div>
    </div>
  )
}

function fitChanges(before: FurniturePlacement[], after: FurniturePlacement[]) {
  const notes = new Set<string>()
  for (const a of before) {
    const b = after.find((v) => v.room === a.room && v.kind === a.kind)
    const label = a.name || '家具'
    if (!b) notes.add(label + '空间不足，已移除')
    else if (a.x !== b.x || a.z !== b.z || a.w !== b.w || a.d !== b.d || a.turn !== b.turn)
      notes.add(label + '已避让门洞')
  }
  for (const b of after) {
    if (!before.some((a) => a.room === b.room && a.kind === b.kind))
      notes.add((b.name || '家具') + '已恢复')
  }
  return [...notes].join('，')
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
        <b>{item ? item.name + ' · ' + item.id : cmd.op === 'create' ? '重新布局' : '复核变更'}</b>
        {item ? <span>家具调整</span> : count !== undefined && <span>{count} 个图元变化</span>}
      </div>
      {item && target ? (
        <p>
          {cmd.op === 'rotate_furniture' && (cmd.turns === 2 ? '旋转 180°' : cmd.turns > 0 ? '顺时针旋转 90°' : '逆时针旋转 90°')}
          {cmd.op === 'rotate_furniture' && delta && '，为避让障碍调整中心位置，'}
          {delta}
        </p>
      ) : prev && after ? (
        <div className="changes">
          {(['left', 'width', 'right'] as const).map((k, i) => (
            <div key={k}>
              <small>{(prev.axis === 'y' ? ['上墙段', '门洞宽', '下墙段'] : ['左墙段', '门洞宽', '右墙段'])[i]} · mm</small>
              <div>
                {prev[k]} <span>→</span> <b>{after[k]}</b>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p>
          {cmd.op === 'create'
            ? '将生成新的户型版本，可撤销回原图。'
            : '仅更新房间名称，几何尺寸保持不变。'}
        </p>
      )}
      {note && <p>示意布置 · {note}</p>}
      <div className="buttons">
        <button className="outline" onClick={discard}>
          放弃
        </button>
        <button className="primary" onClick={accept}>
          <Check />
          应用修改
        </button>
      </div>
    </div>
  )
}
