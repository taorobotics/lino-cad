import { t } from './i18n'
import {
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  VSMShadowMap,
  WebGLRenderer,
} from 'three'
import { duration, ease, layoutKey, planModel } from './planModel'
import type { Plan, SceneData } from './core'

export type Playback = 'playing' | 'paused' | 'done'
export type ModelView = {
  plan: Plan
  data: SceneData
  selected?: string
  hidden: string[]
  overlay?: Plan
  editable: boolean
  select: (id?: string) => void
  draggingFurniture?: boolean
  onFurnitureDrag?: (id: string, dx: number, dz: number, phase: 'move' | 'end' | 'cancel') => void
}
const defaultAngle = 0.43
const defaultElevation = 0.78
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

/** Own one renderer per editor. A local edit moves existing meshes, keeping the camera intact. */
export function planScene(
  host: HTMLElement,
  initial: ModelView,
  onStatus: (s: Playback) => void,
  fallback: () => void,
) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  if (!context) throw new Error('No WebGL2')
  const renderer = new WebGLRenderer({ canvas, context, alpha: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  renderer.shadowMap.autoUpdate = false
  function describeCanvas() {
    canvas.setAttribute('aria-label', t('三维户型，空白处拖动旋转，滚轮缩放，点选家具、房间或门',
      '3D 格局，拖曳旋轉，滾輪縮放，可點選家具、房間或門',
      '3D plan. Drag to orbit, scroll to zoom, select furniture, rooms or doors.',
      '3D 間取り。ドラッグで回転、スクロールでズーム。家具や部屋、ドアを選択できます。'))
  }
  describeCanvas()
  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 50, 115000)
  const sun = new DirectionalLight(0xfff8ef, 1.37)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.radius = 10
  sun.shadow.blurSamples = 8
  sun.shadow.normalBias = 18
  sun.shadow.bias = -0.00025
  const fill = new DirectionalLight(0xeafaff, 0.7)
  fill.position.set(5, 4, 9)
  scene.add(sun, fill, new HemisphereLight(0xf5f9ff, 0xb9cccc, 1.94))
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  const ground = new Plane(new Vector3(0, 1, 0), 0)
  const raycaster = new Raycaster()
  const local = new Vector2()
  const projected = new Vector3()
  let current = initial
  let model = planModel(current.plan, current.data)
  scene.add(model.root)
  let hidden = new Set(current.hidden)
  let from = model.doors.map((d) => d.current())
  let width = 0,
    height = 0
  let playTime = media.matches ? duration : 0
  let editing = 1
  let paused = false
  let prevStatus: Playback | undefined
  let prev = 0,
    frame = 0,
    disposed = false
  let azimuth = defaultAngle,
    elevation = defaultElevation,
    zoom = 1
  let dx = 0,
    dy = 0
  let dirty = true
  let drag:
    | { id: string; pointer: number; start: Vector3; x: number; z: number; active: boolean }
    | undefined
  let shadowDrag: string | undefined
  const labels = host.parentElement!.querySelector<HTMLElement>('.room-tags')!
  const progress = host.parentElement!.querySelector<HTMLElement>('.build-progress i')!
  host.appendChild(canvas)

  function lights() {
    const r = Math.max(2400, Math.hypot(current.plan.width, current.plan.depth) * 0.56)
    sun.position.set(-r * 0.7, r * 1.5, -r * 0.46)
    Object.assign(sun.shadow.camera, { left: -r, right: r, bottom: -r, top: r, near: 100, far: r * 3.5 })
    sun.shadow.camera.updateProjectionMatrix()
  }
  function view() {
    const rotate = ease(playTime / duration)
    const trace = current.plan.kind === 'trace'
    const angle = azimuth - (trace ? defaultAngle : 0.285) * (1 - rotate),
      tilt = Math.min(1.55, elevation + (trace ? 0.75 : 0.42) * (1 - rotate))
    const radius = Math.max(44000, Math.hypot(current.plan.width, current.plan.depth) * 1.5)
    camera.far = Math.max(115000, radius * 2)
    const cos = Math.cos(angle),
      sin = Math.sin(angle),
      rise = Math.sin(tilt)
    camera.position.set(
      radius * sin * Math.cos(tilt),
      radius * rise + 520,
      radius * cos * Math.cos(tilt),
    )
    camera.lookAt(0, 520, 0)
    const { width: w, depth: d } = current.plan
    const x = w * Math.abs(cos) + d * Math.abs(sin)
    const y = (w * Math.abs(sin) + d * Math.abs(cos)) * rise + 2100 * Math.cos(tilt)
    const ratio = width / height
    const half = (Math.max(x + 320, (y + 320) * ratio) * 0.54) / zoom
    const cx = dx * 2 * half,
      cy = (dy * 2 * half) / ratio
    camera.left = -half + cx
    camera.right = half + cx
    camera.top = half / ratio + cy
    camera.bottom = -half / ratio + cy
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function positionLabels() {
    for (const tag of labels.querySelectorAll<HTMLElement>('[data-tag], [data-furniture-id]')) {
      const center = !!tag.dataset.furnitureId
      const id = tag.dataset.furnitureId || tag.dataset.tag!
      const mesh = model.furniture?.(id)
      const pos = model.anchor(id, center).project(camera)
      const hot = !center && id === current.selected
      const edge = hot ? Math.min(46, (100 * 81) / width) : 0
      tag.style.left = clamp((1 + pos.x) * 50, edge, 100 - edge) + '%'
      tag.style.top = (1 - pos.y) * 50 + '%'
      const inFrame = Math.abs(pos.x) <= 1 && Math.abs(pos.y) <= 1
      tag.style.visibility = playTime >= 2.4 && inFrame && (!mesh || mesh.visible) ? 'visible' : 'hidden'
    }
    progress.style.transform = 'scaleX(' + playTime / duration + ')'
  }
  function status() {
    const s = playTime >= duration ? 'done' : paused ? 'paused' : 'playing'
    if (s !== prevStatus) {
      onStatus(s)
      prevStatus = s
    }
  }
  function schedule() {
    if (!frame && !disposed && width && height && !document.hidden) frame = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    frame = 0
    if (!width || !height || disposed || document.hidden) return
    const dt = prev ? clamp((now - prev) / 1000, 0, 0.12) : 0
    prev = now
    const moving = !paused && !drag && playTime < duration
    const motion = moving || editing < 1
    if (moving) playTime = Math.min(duration, playTime + dt)
    editing = Math.min(1, editing + dt / 0.5)
    view()
    if (dirty || motion) {
      const active = current.draggingFurniture || drag?.active
      const selected = drag?.active ? drag.id : current.selected
      model.draw(playTime, current.plan, from, ease(editing), hidden, selected, current.overlay, active)
      // A lifted object stops casting its old shadow. Reuse the remaining
      // static shadow map until the furniture is set back down.
      const movingId = active ? selected : undefined
      renderer.shadowMap.needsUpdate = !movingId || movingId !== shadowDrag || motion
      shadowDrag = movingId
      dirty = false
    }
    renderer.render(scene, camera)
    positionLabels()
    status()
    if ((moving && playTime < duration) || editing < 1) schedule()
    else prev = 0
  }
  function resize() {
    if (drag) cancelGesture()
    width = host.clientWidth
    height = host.clientHeight
    prev = 0
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(2, Math.max(1.5, devicePixelRatio), 2100 / Math.max(width, height)))
    renderer.setSize(width, height, false)
    schedule()
  }
  function reset() {
    azimuth = defaultAngle
    elevation = defaultElevation
    zoom = 1
    dx = dy = 0
    schedule()
  }
  function scale(factor: number) {
    zoom = clamp(zoom * factor, 0.6, 4)
    schedule()
  }
  function rebuild(animate: boolean) {
    scene.remove(model.root)
    model.dispose()
    model = planModel(current.plan, current.data)
    scene.add(model.root)
    from = model.doors.map((d) => d.current())
    lights()
    editing = 1
    paused = false
    playTime = animate ? 0 : duration
    dirty = true
    prev = 0
    reset()
    status()
  }
  function update(next: ModelView) {
    describeCanvas()
    const last = current
    const movingId = drag?.id
    if (
      movingId &&
      (!next.editable ||
        !next.onFurnitureDrag ||
        next.hidden.includes('furniture') ||
        next.plan.traceId !== last.plan.traceId ||
        !next.data.furniture.some((item) => item.id === movingId))
    ) {
      cancelGesture()
    }
    current = next
    hidden = new Set(current.hidden)
    if (layoutKey(next.plan) !== layoutKey(last.plan)) {
      rebuild(!media.matches)
      return
    }
    const refitted =
      next.data.furniture !== last.data.furniture && model.updateFurniture?.(next.data.furniture)
    if (next.plan !== last.plan || refitted) {
      const moved = next.plan.doors.some(
        (door, i) =>
          door.x !== last.plan.doors[i].x ||
          door.y !== last.plan.doors[i].y ||
          door.width !== last.plan.doors[i].width,
      )
      from = model.doors.map((d) => d.current())
      const live = next.draggingFurniture || drag?.active
      editing = (moved || refitted) && !media.matches && !live ? 0 : 1
      if (!live || !drag) {
        playTime = duration
        paused = false
      }
      prev = 0
    }
    dirty = true
    schedule()
  }
  function toggle() {
    if (playTime >= duration) {
      rebuild(true)
      return
    }
    paused = !paused
    prev = 0
    status()
    schedule()
  }
  function skip() {
    playTime = duration
    editing = 1
    paused = false
    dirty = true
    schedule()
  }
  function pointRay(x: number, y: number) {
    const bounds = canvas.getBoundingClientRect()
    local.set(((x - bounds.left) / width) * 2 - 1, 1 - ((y - bounds.top) / height) * 2)
    raycaster.setFromCamera(local, camera)
  }
  function hitTest() {
    return raycaster.intersectObjects(
      model.selectable.filter(
        (mesh) =>
          mesh.visible &&
          !(hidden.has('door') && mesh.userData.target.startsWith('D')) &&
          !(hidden.has('furniture') && mesh.userData.furniture),
      ),
      false,
    )[0]?.object.userData
  }
  function pick(x: number, y: number) {
    if (!current.editable) return
    pointRay(x, y)
    const hit = hitTest()
    if (hit) return current.select(hit.target)
    if (!raycaster.ray.intersectPlane(ground, projected)) return
    const plan = current.plan
    const u = projected.x + plan.width / 2,
      v = projected.z + plan.depth / 2
    const door =
      !hidden.has('door') &&
      plan.doors.find((d) => {
        const x = Math.abs(u - d.x),
          z = Math.abs(v - d.y)
        return d.axis === 'y' ? z < d.width / 2 + 110 && x < 330 : x < d.width / 2 + 110 && z < 330
      })
    const room = plan.rooms.find((r) => Math.abs(u - r.x) <= r.w / 2 && Math.abs(v - r.y) <= r.h / 2)
    current.select(door ? door.id : room?.id)
  }

  let moved = false
  const pointers = new Map<number, Vector2>()
  const gap = () => {
    const [a, b] = [...pointers.values()]
    return a.distanceTo(b)
  }
  function finishDrag(phase: 'cancel' | 'end') {
    const previous = drag
    drag = undefined
    canvas.style.cursor = ''
    if (!previous) return
    if (previous.active) current.onFurnitureDrag?.(previous.id, previous.x, previous.z, phase)
    dirty = true
    prev = 0
    schedule()
  }
  function cancelGesture() {
    for (const id of pointers.keys()) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    }
    pointers.clear()
    moved = false
    finishDrag('cancel')
  }
  function displacement(e: PointerEvent) {
    if (!drag) return
    pointRay(e.clientX, e.clientY)
    if (!raycaster.ray.intersectPlane(ground, projected)) return
    drag.x = Math.round(projected.x - drag.start.x)
    drag.z = Math.round(projected.z - drag.start.z)
  }
  function down(e: PointerEvent) {
    if (pointers.size >= 2) return
    canvas.style.cursor = ''
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new Vector2(e.clientX, e.clientY))
    moved = pointers.size > 1
    if (moved) {
      finishDrag('cancel')
      return
    }
    if (
      !current.editable ||
      !current.onFurnitureDrag ||
      e.button !== 0 ||
      e.shiftKey ||
      hidden.has('furniture')
    )
      return
    pointRay(e.clientX, e.clientY)
    const hit = hitTest()
    if (hit?.furniture && raycaster.ray.intersectPlane(ground, projected)) {
      drag = {
        id: hit.target,
        pointer: e.pointerId,
        start: projected.clone(),
        x: 0,
        z: 0,
        active: false,
      }
    }
  }
  function move(e: PointerEvent) {
    const p = pointers.get(e.pointerId)
    if (!p) {
      if (e.pointerType === 'mouse' && !e.buttons && model.furniture && current.editable) {
        pointRay(e.clientX, e.clientY)
        const hit = hitTest()
        canvas.style.cursor =
          hit?.furniture && current.onFurnitureDrag && !e.shiftKey ? 'move' : hit ? 'pointer' : ''
      }
      return
    }
    const x = e.clientX - p.x,
      y = e.clientY - p.y
    if (!moved && Math.hypot(x, y) < 4) return
    moved = true
    if (drag?.pointer === e.pointerId) {
      p.set(e.clientX, e.clientY)
      if (!drag.active) {
        drag.active = true
        canvas.style.cursor = 'move'
        current.select(drag.id)
      }
      displacement(e)
      current.onFurnitureDrag?.(drag.id, drag.x, drag.z, 'move')
      return
    }
    if (pointers.size === 2) {
      const old = gap()
      p.set(e.clientX, e.clientY)
      if (old > 1) scale(gap() / old)
      return
    }
    if (e.shiftKey || e.buttons === 2 || e.buttons === 4) {
      dx = clamp(dx - x / width, -1.8, 1.8)
      dy = clamp(dy + y / height, -1.8, 1.8)
    } else {
      azimuth -= x * 0.008
      elevation = clamp(elevation + y * 0.005, 0.24, 1.13)
    }
    p.set(e.clientX, e.clientY)
    schedule()
  }
  function up(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return
    if (drag?.pointer === e.pointerId) {
      const id = drag.id,
        active = drag.active
      if (e.type === 'pointerup') displacement(e)
      finishDrag(e.type === 'pointerup' ? 'end' : 'cancel')
      if (!active && e.type === 'pointerup' && current.editable) current.select(id)
      return
    }
    if (!moved && e.type === 'pointerup' && e.button === 0) pick(e.clientX, e.clientY)
  }
  const prevent = (e: Event) => e.preventDefault()
  const wheel = (e: WheelEvent) => {
    e.preventDefault()
    if (drag) return
    scale(Math.exp(-e.deltaY * 0.0014))
  }
  const visibility = () => {
    if (document.hidden) cancelGesture()
    prev = 0
    schedule()
  }
  const lost = (e: Event) => {
    e.preventDefault()
    cancelGesture()
    fallback()
  }
  const stop = new AbortController()
  const opts = { signal: stop.signal }
  document.addEventListener('visibilitychange', visibility, opts)
  window.addEventListener('blur', cancelGesture, opts)
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && drag) cancelGesture()
    },
    opts,
  )
  canvas.addEventListener('pointerdown', down, opts)
  canvas.addEventListener('pointermove', move, opts)
  canvas.addEventListener('pointerup', up, opts)
  canvas.addEventListener('pointercancel', up, opts)
  canvas.addEventListener('lostpointercapture', up, opts)
  canvas.addEventListener('wheel', wheel, { ...opts, passive: false })
  canvas.addEventListener('contextmenu', prevent, opts)
  canvas.addEventListener('webglcontextlost', lost, opts)
  media.addEventListener(
    'change',
    () => {
      if (media.matches) skip()
    },
    opts,
  )
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  lights()
  resize()
  status()
  function dispose() {
    disposed = true
    cancelGesture()
    cancelAnimationFrame(frame)
    observer.disconnect()
    stop.abort()
    model.dispose()
    sun.shadow.dispose()
    renderer.dispose()
    canvas.remove()
  }
  return { update, reset, scale, toggle, skip, dispose }
}
