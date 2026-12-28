import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Armchair,
  Pause,
  Play,
  RotateCcw,
  Scan,
  Minus,
  Plus,
  Tags,
  SkipForward,
  Box,
} from 'lucide-react'
import type { ModelView, Playback, planScene } from './planScene'
import './model.css'

type Controller = ReturnType<typeof planScene>
type Props = ModelView & { toPlan: () => void; toggleLayer: (key: string) => void }
export default function ModelPanel(props: Props) {
  const { plan, selected, select, overlay, hidden, editable } = props
  const [play, setPlay] = useState<Playback>('playing')
  const [labels, showLabels] = useState(false)
  const [failed, fail] = useState(false)
  const [attempt, retry] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const engine = useRef<Controller>(undefined)
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
    engine.current?.update(props)
  }, [
    props.plan,
    props.data,
    props.selected,
    props.overlay,
    props.hidden,
    props.editable,
    props.select,
    props.onFurnitureDrag,
    props.draggingFurniture,
    labels,
  ])
  useEffect(() => {
    if (failed) return
    let live = true
    import('./planScene')
      .then(({ planScene }) => {
        if (live && host.current)
          engine.current = planScene(host.current, latest.current, setPlay, () => fail(true))
      })
      .catch(() => {
        if (live) fail(true)
      })
    return () => {
      live = false
      engine.current?.dispose()
      engine.current = undefined
    }
  }, [failed, attempt])
  const door = plan.doors.find((d) => d.id === selected)
  const traced = plan.kind === 'trace'
  const furnished = !hidden.includes('furniture')
  const objects =
    traced && furnished ? props.data.furniture.filter((item) => item.id && item.kind !== 'rug') : []
  const item = objects.find((object) => object.id === selected)
  const before = overlay?.doors.find((d) => d.id === selected)
  const delta = before && door ? Math.round(door.left - before.left) : 0
  const caption = door
    ? delta
      ? (delta > 0 ? '+' : '') + delta + ' mm'
      : '宽 ' + Math.round(door.width) + ' mm'
    : ''
  const action = play === 'playing' ? '暂停建造' : play === 'paused' ? '继续建造' : '重播建造'
  return (
    <section className="model-panel" aria-label="三维模型" data-playback={play}>
      {failed ? (
        <div className="fallback">
          <Box />
          <b>此浏览器暂时无法显示 3D</b>
          <span>请开启 WebGL 2 和硬件加速，或在平面图中继续编辑。</span>
          <div className="buttons">
            <button
              className="outline"
              onClick={() => {
                fail(false)
                retry((n) => n + 1)
              }}
            >
              重试
            </button>
            <button className="primary" onClick={props.toPlan}>
              切到 2D
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="stage" ref={host} />
          <div className="room-tags">
            {objects.map((object) => (
              <button
                key={object.id}
                type="button"
                data-furniture-id={object.id}
                data-furniture-kind={object.kind}
                disabled={!editable}
                aria-label={'选中' + (object.name || '家具') + ' ' + object.id}
                aria-pressed={selected === object.id}
                style={{
                  position: 'absolute',
                  transform: 'translate(-50%, -50%)',
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  pointerEvents: 'none',
                  visibility: 'hidden',
                }}
                onClick={() => editable && select(object.id)}
              />
            ))}
            {item && (
              <div className="room-tag hot" data-tag={item.id}>
                {item.name || '家具'} {item.id}
                <small>
                  {Math.round(item.w!)} × {Math.round(item.d!)} mm
                </small>
              </div>
            )}
            {plan.rooms
              .filter((r) => r.id === selected || (labels && !door && !hidden.includes('text')))
              .map((r) => {
                const old = overlay?.rooms.find((o) => o.id === r.id)
                return (
                  <button
                    onClick={() => editable && select(r.id)}
                    className={'room-tag' + (r.id === selected ? ' hot' : '')}
                    key={r.id}
                    data-tag={r.id}
                  >
                    {old && old.name !== r.name ? <s>{old.name}</s> : null}
                    {r.name}
                    {r.id === selected && <small>{r.area.toFixed(2)} m²</small>}
                  </button>
                )
              })}
            {traced &&
              labels &&
              !door &&
              !item &&
              !hidden.includes('door') &&
              plan.doors.map((d) => (
                <button
                  key={d.id}
                  className="room-tag"
                  data-tag={d.id}
                  onClick={() => editable && select(d.id)}
                >
                  {d.id}
                </button>
              ))}
            {door && !hidden.includes('door') && (
              <div className="room-tag hot" data-tag={door.id}>
                {door.name} {door.id} <small>{caption}</small>
              </div>
            )}
          </div>
          <div className="canvas-tools">
            <div className="toolgroup">
              {traced && props.data.furniture.length > 0 && (
                <button
                  type="button"
                  className="fit-toggle"
                  aria-label="家具示意"
                  aria-pressed={furnished}
                  title={
                    furnished ? '隐藏自动布置的示意家具，查看原始线稿' : '在二维和三维中显示示意家具'
                  }
                  onClick={() => props.toggleLayer('furniture')}
                >
                  <Armchair />
                  <span>家具示意</span>
                </button>
              )}
              <button
                onClick={() => showLabels((v) => !v)}
                className={labels ? 'chosen' : ''}
                disabled={
                  traced ? hidden.includes('door') || !plan.doors.length : hidden.includes('text')
                }
                title={traced ? '门编号' : '房间名称'}
                aria-pressed={labels}
              >
                <Tags />
              </button>
            </div>
            <div className="toolgroup">
              <button title="缩小模型" onClick={() => engine.current?.scale(0.8)}>
                <Minus />
              </button>
              <button title="放大模型" onClick={() => engine.current?.scale(1.25)}>
                <Plus />
              </button>
              <button title="重置视角" onClick={() => engine.current?.reset()}>
                <Scan />
              </button>
            </div>
          </div>
          <div className="model-foot">
            <div className="toolgroup player">
              <button title={action} aria-label={action} onClick={() => engine.current?.toggle()}>
                {play === 'done' ? <RotateCcw /> : play === 'paused' ? <Play /> : <Pause />}
                <span>{action}</span>
              </button>
              {play !== 'done' && (
                <button title="跳至完成" aria-label="跳至完成" onClick={() => engine.current?.skip()}>
                  <SkipForward />
                </button>
              )}
              <div className="build-progress">
                <i />
              </div>
            </div>
            <span className="gesture">
              {objects.length && props.onFurnitureDrag && editable
                ? '拖动家具 · 空白处旋转 · 滚轮缩放'
                : '拖动旋转 · 滚轮缩放 · Shift 拖动平移'}
            </span>
          </div>
        </>
      )}
    </section>
  )
}
