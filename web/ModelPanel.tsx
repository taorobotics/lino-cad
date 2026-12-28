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
import { t, doorLabel, label } from './i18n'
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
      : t('宽 ', '寬 ', 'Width ', '幅 ') + Math.round(door.width) + ' mm'
    : ''
  const action = play === 'playing' ? t('暂停建造', '暫停建造', 'Pause build', '組み立てを一時停止') : play === 'paused' ? t('继续建造', '繼續建造', 'Resume build', '組み立てを再開') : t('重播建造', '重播建造', 'Replay build', '組み立てを再生')
  return (
    <section className="model-panel" aria-label={t('三维模型', '立體模型', '3D model', '3Dモデル')} data-playback={play}>
      {failed ? (
        <div className="fallback">
          <Box />
          <b>{t('此浏览器暂时无法显示 3D', '此瀏覽器暫時無法顯示 3D', '3D is unavailable in this browser', 'このブラウザーでは3Dを表示できません')}</b>
          <span>{t('请开启 WebGL 2 和硬件加速，或在平面图中继续编辑。', '請開啟 WebGL 2 和硬體加速，或在平面圖中繼續編輯。', 'Enable WebGL 2 and hardware acceleration, or keep editing in 2D.', 'WebGL 2とハードウェアアクセラレーションを有効にするか、平面図で編集を続けてください。')}</span>
          <div className="buttons">
            <button
              className="outline"
              onClick={() => {
                fail(false)
                retry((n) => n + 1)
              }}
            >
              {t('重试', '重試', 'Retry', '再試行')}
            </button>
            <button className="primary" onClick={props.toPlan}>
              {t('切到 2D', '切換到 2D', 'Switch to 2D', '2Dに切り替え')}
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
                aria-label={t('选中', '選取', 'Select ', '') + label(object.name || '家具') + ' ' + object.id + t('', '', '', 'を選択')}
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
                {label(item.name || '家具')} {item.id}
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
                    {old && old.name !== r.name ? <s>{label(old.name)}</s> : null}
                    {label(r.name)}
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
                {doorLabel(door.name)} {door.id} <small>{caption}</small>
              </div>
            )}
          </div>
          <div className="canvas-tools">
            <div className="toolgroup">
              {traced && props.data.furniture.length > 0 && (
                <button
                  type="button"
                  className="fit-toggle"
                  aria-label={t('家具示意', '家具示意', 'Furniture', '家具の表示')}
                  aria-pressed={furnished}
                  title={
                    furnished ? t('隐藏自动布置的示意家具，查看原始线稿', '隱藏自動配置的示意家具，查看原始線稿', 'Hide suggested furniture to see the original drawing', '配置例の家具を隠して元の図面を表示') : t('在二维和三维中显示示意家具', '在平面圖與立體圖中顯示示意家具', 'Show suggested furniture in 2D and 3D', '2Dと3Dで家具の配置例を表示')
                  }
                  onClick={() => props.toggleLayer('furniture')}
                >
                  <Armchair />
                  <span>{t('家具示意', '家具示意', 'Furniture', '家具の表示')}</span>
                </button>
              )}
              <button
                onClick={() => showLabels((v) => !v)}
                className={labels ? 'chosen' : ''}
                disabled={
                  traced ? hidden.includes('door') || !plan.doors.length : hidden.includes('text')
                }
                title={traced ? t('门编号', '門編號', 'Door IDs', 'ドア番号') : t('房间名称', '房間名稱', 'Room names', '部屋名')}
                aria-pressed={labels}
              >
                <Tags />
              </button>
            </div>
            <div className="toolgroup">
              <button title={t('缩小模型', '縮小模型', 'Zoom out of model', 'モデルを縮小')} onClick={() => engine.current?.scale(0.8)}>
                <Minus />
              </button>
              <button title={t('放大模型', '放大模型', 'Zoom in on model', 'モデルを拡大')} onClick={() => engine.current?.scale(1.25)}>
                <Plus />
              </button>
              <button title={t('重置视角', '重設視角', 'Reset view', '視点をリセット')} onClick={() => engine.current?.reset()}>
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
                <button title={t('跳至完成', '跳至完成', 'Skip to end', '完成形を表示')} aria-label={t('跳至完成', '跳至完成', 'Skip to end', '完成形を表示')} onClick={() => engine.current?.skip()}>
                  <SkipForward />
                </button>
              )}
              <div className="build-progress">
                <i />
              </div>
            </div>
            <span className="gesture">
              {objects.length && props.onFurnitureDrag && editable
                ? t('拖动家具 · 空白处旋转 · 滚轮缩放', '拖曳家具 · 空白處旋轉 · 滾輪縮放', 'Drag furniture · Drag elsewhere to orbit · Scroll to zoom', '家具をドラッグ · 余白で回転 · ホイールでズーム')
                : t('拖动旋转 · 滚轮缩放 · Shift 拖动平移', '拖曳旋轉 · 滾輪縮放 · Shift 拖曳平移', 'Drag to orbit · Scroll to zoom · Shift-drag to pan', 'ドラッグで回転 · ホイールでズーム · Shift＋ドラッグで移動')}
            </span>
          </div>
        </>
      )}
    </section>
  )
}
