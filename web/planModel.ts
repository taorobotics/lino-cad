import {
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  LineDashedMaterial,
  LineSegments,
  BufferGeometry,
  Float32BufferAttribute,
  Vector3,
} from 'three'
import { Parts } from './houseModel'
import { buildFurniture } from './planFurniture'
import { traceFurniture } from './traceFurniture'
import { traceDoor, traceHeight, traceShell } from './traceModel'
import type { Plan, Door, Footprint, SceneData } from './core'

const ivory = 0xfcfcfa,
  trim = 0x485d65
const PI = Math.PI
export function ease(t: number) {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}
export const duration = 4.6
export const layoutKey = (p: Plan) =>
  p.kind === 'trace'
    ? ['trace', p.traceId, p.width, p.depth, ...p.doors.map((d) => d.id)].join('-')
    : [p.width, p.depth, p.bedrooms, p.bathrooms, p.study].join('-')

/** Plan units are mm. East is +X, north is -Z and Y is height. */
function ground(group: Group, plan: Plan, data: SceneData) {
  const { width: w, depth: d } = plan
  const slab = new Parts()
  slab.box(-48, -48, -229, w + 96, d + 96, 223, ivory, 28)
  slab.box(-17, -17, -257, w + 34, d + 34, 32, 0x8ca5a7, 12)
  slab.box(0, 0, -8, w, d, 8, 0xf7f4eb)
  for (let z = 490; z < d - 200; z += 295) slab.box(200, z, 0, w - 400, 4, 1, 0xd8d4cb)
  slab.finish(group)

  // Baked soft ground shadow and the opening frame of the build sequence.
  function sheet(pad: number, y: number, res: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    const canvas = document.createElement('canvas')
    const W = w + 2 * pad,
      D = d + 2 * pad
    const scale = res / Math.max(W, D)
    canvas.width = Math.ceil(scale * W)
    canvas.height = Math.ceil(scale * D)
    const ctx = canvas.getContext('2d')!
    ctx.scale(canvas.width / W, canvas.height / D)
    ctx.translate(pad, pad)
    draw(ctx)
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 4
    const mat = new MeshBasicMaterial({ map, transparent: true, depthWrite: false })
    const plane = new Mesh(new PlaneGeometry(W, D), mat)
    plane.rotation.x = -PI / 2
    plane.position.set(w / 2, y, d / 2)
    group.add(plane)
    return mat
  }
  sheet(Math.max(w, d) * 0.22, -338, 512, (ctx) => {
    for (const [blur, opacity, offset] of [
      [25, 0.23, 310],
      [9, 0.18, 60],
    ]) {
      ctx.fillStyle = '#1e414f'
      ctx.shadowColor = 'rgba(26,55,65,' + opacity + ')'
      ctx.shadowBlur = blur
      ctx.shadowOffsetX = 2 * ctx.canvas.width
      ctx.fillRect((-ctx.canvas.width * 2) / ctx.getTransform().a, offset, w, d)
    }
  })
  const contact = sheet(0, 2, 768, (ctx) => {
    ctx.shadowColor = 'rgba(26,48,59,.42)'
    ctx.shadowBlur = 9
    ctx.shadowOffsetX = ctx.canvas.width
    for (const r of [...data.walls.filter((x) => !x.door), ...data.windows])
      ctx.fillRect(r.x - w, r.z, r.w, r.d)
  })
  const blueprint = sheet(0, 4, 1536, (ctx) => {
    ctx.fillStyle = '#fbfdfd'
    ctx.fillRect(0, 0, w, d)
    ctx.fillStyle = '#254751'
    for (const r of data.walls) ctx.fillRect(r.x, r.z, r.w, r.d)
    ctx.strokeStyle = '#557e87'
    ctx.lineWidth = 16
    for (const r of data.windows) {
      ctx.strokeRect(r.x, r.z, r.w, r.d)
      const vertical = r.d > r.w
      ctx.strokeRect(
        r.x + (vertical ? 75 : 0),
        r.z + (vertical ? 0 : 75),
        vertical ? 50 : r.w,
        vertical ? r.d : 50,
      )
    }
    ctx.strokeStyle = '#008676'
    for (const door of plan.doors) {
      const room = plan.rooms.find((r) => r.id === door.roomId)!
      const sign = room.band === 'south' ? 1 : -1
      const x = door.x - door.width / 2,
        z = door.y + sign * (room.band === 'living' ? 100 : 60)
      ctx.beginPath()
      ctx.moveTo(x, z)
      ctx.lineTo(x, z + door.width * sign)
      ctx.arc(x, z, door.width, (sign * PI) / 2, 0, sign === 1)
      ctx.stroke()
    }
  })
  return (time: number) => {
    blueprint.opacity = 1 - ease((time - 0.55) / 0.95)
    blueprint.visible = blueprint.opacity > 0
    contact.opacity = ease((time - 0.55) / 1.2)
  }
}

function addWindow(base: Parts, frames: Parts, r: Footprint, height: number) {
  const { x, z, w, d } = r,
    vertical = d > w
  const len = vertical ? d : w
  base.box(x, z, 0, w, d, 325)
  base.box(x - 10, z - 10, 325, w + 20, d + 20, 43, ivory, 7)
  const bar = (u: number, y: number, length: number, h: number) => {
    if (vertical) frames.box(x + 75, z + u, y, 50, length, h, trim)
    else frames.box(x + u, z + 75, y, length, 50, h, trim)
  }
  for (const y of [368, height - 36]) bar(0, y, len, 36)
  for (const i of [0, 1, 2, 3])
    bar(i === 0 ? 0 : i === 3 ? len - 38 : Math.round((len * i) / 3) - 19, 368, 38, height - 368)
}

function makeDoor(
  parent: Group,
  door: Door,
  sign: number,
  returns: Footprint[],
  height: number,
  source?: ReturnType<typeof traceDoor>,
) {
  const group = new Group()
  parent.add(group)
  const axis = source?.axis ?? ((d: Door) => d.x)
  const [a, b] = returns.slice().sort((a, b) => a.x - b.x)
  const blank = new Parts()
  blank.box(0, 0, 0, 1000, a.d, height, ivory, 6)
  const left = blank.finish(group)
  const right = left.clone()
  group.add(right)
  left.position.set(a.x, 0, a.z)
  right.position.z = b.z
  const end = b.x + b.w

  const wood = new Parts()
  wood.box(-18, a.z - 12, 0, 36, a.d + 24, height + 15, 0x8a775e, 5)
  if (source) {
    for (const z of [a.z - 17, a.z + a.d + 4]) {
      wood.box(-26, z, 0, 52, 13, height + 17, 0xc6a786, 3)
    }
  }
  const jamb = wood.finish(group),
    far = jamb.clone()
  group.add(far)
  const parts = new Parts()
  parts.box(10, -24, 5, 875, 48, height - 18, 0xd0b99d, 7)
  parts.box(771, -54, height * 0.63, 25, 108, 25, trim)
  parts.box(664, -58, height * 0.63 - 4, 132, 20, 29, trim, 4)
  if (source) {
    parts.box(664, 38, height * 0.63 - 4, 132, 20, 29, trim, 4)
    for (const z of [-27, 24]) {
      parts.box(90, z, 75, 700, 3, height - 160, 0xdac5ae, 2)
    }
    for (const y of [0.15, 0.83]) parts.disc(9, 0, y * height, 16, 72, trim)
  }
  const panel = parts.finish(group)
  const hinge = source?.across ?? door.y + (sign * a.d) / 2
  panel.position.z = hinge
  const dots = new Parts()
  for (let i = 0; i < 24; i++) {
    const angle = (PI * i) / 48
    dots.box(
      900 * Math.cos(angle) - 9,
      sign * 900 * Math.sin(angle) - 16,
      7,
      18,
      32,
      5,
      0x4a9b8d,
      0,
      -sign * angle,
    )
  }
  const swing = dots.finish(group)
  swing.position.z = hinge
  swing.castShadow = false
  swing.material.transparent = true
  const ghostMaterial = new LineDashedMaterial({
    color: 0xc55a24,
    dashSize: 60,
    gapSize: 42,
    depthTest: false,
    transparent: true,
    opacity: 0.88,
  })
  const ghost = new LineSegments(new BufferGeometry(), ghostMaterial)
  ghost.renderOrder = 5
  group.add(ghost)
  let prevKey = ''
  function showOld(old?: Door) {
    ghost.visible = !!old
    if (!old) return
    const key = axis(old) + ':' + old.width
    if (key === prevKey) return
    prevKey = key
    const x = axis(old) - old.width / 2,
      z = hinge + sign * old.width,
      h = height + 25
    ghost.geometry.dispose()
    ghost.geometry = new BufferGeometry()
    ghost.geometry.setAttribute(
      'position',
      new Float32BufferAttribute(
        [
          x,
          8,
          hinge,
          x,
          h,
          hinge,
          x,
          h,
          hinge,
          x,
          h,
          z,
          x,
          h,
          z,
          x,
          8,
          z,
          x,
          8,
          z,
          x,
          8,
          hinge,
          x + old.width,
          h,
          hinge,
          x + old.width,
          5,
          hinge,
        ],
        3,
      ),
    )
    ghost.computeLineDistances()
  }

  const normal = new Color(1, 1, 1)
  const selectedWall = new Color(0x4ba99c)
  const selectedDoor = new Color(0x10aec1)
  const selectedFrame = new Color(0x079784)
  let current = { x: axis(door), width: door.width }
  const set = (x: number, width: number, opening: number, hot: boolean, hidden: Set<string>) => {
    current = { x, width }
    const start = x - width / 2,
      stop = x + width / 2
    // Wall ends stay fixed while the jambs, leaf and swing share one interpolated opening.
    left.scale.x = Math.max(0, start - a.x) / 1000
    right.position.x = stop
    right.scale.x = Math.max(0, end - stop) / 1000
    panel.position.x = jamb.position.x = swing.position.x = start
    far.position.x = stop
    panel.scale.x = swing.scale.x = swing.scale.z = width / 900
    panel.rotation.y = (-sign * opening * PI) / 2
    left.material.color.copy(hot ? selectedWall : normal)
    panel.material.color.copy(hot ? selectedDoor : normal)
    jamb.material.color.copy(hot ? selectedFrame : normal)
    left.visible = !hidden.has('wall') && left.scale.x > 1e-6
    right.visible = !hidden.has('wall') && right.scale.x > 1e-6
    panel.visible = jamb.visible = far.visible = !hidden.has('door')
    swing.visible = panel.visible && (hot || (!!source && opening > 0))
    swing.material.opacity = hot ? 1 : opening * 0.68
  }
  return {
    group,
    showOld,
    set,
    hinge,
    sign,
    axis,
    anchor: () => source?.anchor(current.x) ?? new Vector3(current.x, 1380, hinge),
    current: () => current,
    objects: [panel, jamb, far, left, right],
  }
}

export function planModel(plan: Plan, data: SceneData) {
  const root = new Group(),
    w = plan.width,
    d = plan.depth
  root.position.set(-w / 2, 0, -d / 2)
  const traced = plan.kind === 'trace'
  const floor = traced ? traceShell(root, plan, data, ease) : ground(root, plan, data)
  const wallGroups = Array.from({ length: 4 }, () => new Parts())
  const paneGroup = new Parts()
  function rank(r: Footprint) {
    return r.d === 200 && r.z === 0
      ? 0
      : r.z + r.d === d && r.d === 200
        ? 3
        : r.w === 200 && (r.x === 0 || r.x + r.w === w)
          ? 1
          : 2
  }
  const heights = [1560, 1010, 1230, 690]
  for (const r of traced ? [] : data.walls) {
    if (r.door) continue
    const i = rank(r)
    wallGroups[i].box(r.x, r.z, 0, r.w, r.d, heights[i], ivory, 7)
  }
  for (const r of traced ? [] : data.windows) {
    const i = rank(r)
    addWindow(wallGroups[i], paneGroup, r, heights[i])
  }
  const walls = traced ? [] : wallGroups.map((p) => p.finish(root)),
    frames = traced ? undefined : paneGroup.finish(root)
  const fitted = traced ? traceFurniture(root, data.furniture, ease) : undefined
  const furniture = (traced ? [] : data.furniture).map((item) => {
    const parts = new Parts()
    buildFurniture(parts, item)
    const mesh = parts.finish(root)
    mesh.position.set(item.x, 0, item.z)
    mesh.scale.setScalar(item.scale)
    mesh.userData.target = item.room
    return mesh
  })
  const doors = plan.doors.map((door) => {
    const source = traced ? traceDoor(root, door) : undefined
    const band = plan.rooms.find((r) => r.id === door.roomId)?.band
    const assembly = source
      ? makeDoor(source.origin, door, source.sign, source.returns, traceHeight(door.y, d), source)
      : makeDoor(
          root,
          door,
          band === 'south' ? 1 : -1,
          data.walls.filter((r) => r.door === door.id),
          band === 'living' ? heights[3] : heights[2],
        )
    for (const part of assembly.objects) part.userData.target = door.id
    return assembly
  })
  const selectable = [...doors.flatMap((d) => d.objects), ...furniture]
  const highlight = new Mesh(
    new PlaneGeometry(1, 1),
    new MeshBasicMaterial({ color: 0x59cbb4, transparent: true, opacity: 0.28, depthWrite: false }),
  )
  highlight.rotation.x = -PI / 2
  root.add(highlight)
  const outline = new LineSegments(
    new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute(
        [
          -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 0,
          0.5, -0.5, 0, -0.5,
        ],
        3,
      ),
    ),
    new LineDashedMaterial({
      color: 0x007a68,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      dashSize: 0.1,
      gapSize: 0.035,
    }),
  )
  outline.computeLineDistances()
  outline.renderOrder = 4
  outline.visible = false
  root.add(outline)
  function draw(
    time: number,
    target: Plan,
    from: Pick<Door, 'x' | 'width'>[],
    factor: number,
    hidden: Set<string>,
    selected?: string,
    original?: Plan,
    dragging = false,
  ) {
    floor(time, hidden)
    fitted?.draw(time, dragging ? 1 : factor, hidden.has('furniture'), selected, dragging)
    walls.forEach((mesh, i) => {
      mesh.visible = !hidden.has('wall')
      mesh.scale.y = 0.001 + 0.999 * ease((time - 0.37 - i * 0.15) / 1.1)
    })
    if (frames) {
      frames.visible = !hidden.has('window')
      frames.scale.y = 0.001 + 0.999 * ease((time - 1.15) / 0.9)
    }
    furniture.forEach((mesh, i) => {
      const f = ease((time - 1.46 - (i * 1.02) / Math.max(1, furniture.length - 1)) / 0.86)
      mesh.visible = f > 0 && !hidden.has('furniture')
      mesh.position.y = 840 * (1 - f) ** 2
      mesh.material.opacity = Math.min(1, f * 2.25)
      mesh.material.transparent = mesh.material.opacity < 1
    })
    doors.forEach((assembly, i) => {
      const door = target.doors[i],
        old = original?.doors[i]
      const x = from[i].x + (assembly.axis(door) - from[i].x) * factor
      const width = from[i].width + (door.width - from[i].width) * factor
      const delay = traced ? 0.45 + Math.floor((door.y / d) * 5) * 0.16 : 0.67
      assembly.group.scale.y = 0.001 + 0.999 * ease((time - delay) / 1.1)
      const stagger = traced ? (0.6 * i) / Math.max(1, doors.length - 1) : i * 0.09
      assembly.set(x, width, ease((time - 2.47 - stagger) / 1.06), door.id === selected, hidden)
      assembly.showOld(
        old && (old.x !== door.x || old.y !== door.y || old.width !== door.width) && !hidden.has('door')
          ? old
          : undefined,
      )
    })
    const room = target.rooms.find((r) => r.id === selected)
    const item = selected ? fitted?.mesh(selected) : undefined
    outline.visible = !!item?.visible && !!item.userData.furniture
    highlight.visible = !!room || outline.visible
    if (room) {
      highlight.scale.set(room.w, room.h, 1)
      highlight.position.set(room.x, 6, room.y)
    } else if (item && outline.visible) {
      const width = item.scale.x * 1000 + 96,
        depth = item.scale.z * 1000 + 96
      outline.position.set(item.position.x, 32, item.position.z)
      outline.scale.set(width, 1, depth)
      outline.rotation.y = item.rotation.y
      highlight.scale.set(width, depth, 1)
      highlight.rotation.set(-PI / 2, item.rotation.y, 0, 'YXZ')
      highlight.position.copy(outline.position)
    }
  }
  function anchor(id: string, center = false) {
    const mesh = fitted?.mesh(id)
    if (mesh) {
      const top = mesh.geometry.boundingBox!.max.y
      const position = mesh.position.clone().add(root.position)
      const surface = mesh.userData.kind === 'wardrobe' ? 0.98 : 0.64
      position.y += center ? top * surface : top + 115
      return position
    }
    const i = plan.doors.findIndex((d) => d.id === id)
    if (i >= 0) return doors[i].anchor().add(root.position)
    const r = plan.rooms.find((r) => r.id === id)
    return r ? new Vector3(r.x - w / 2, 790, r.y - d / 2) : new Vector3()
  }
  function dispose() {
    root.traverse((o) => {
      if (o instanceof Mesh || o instanceof LineSegments) {
        o.geometry.dispose()
        o.material.map?.dispose()
        o.material.dispose()
      }
    })
  }
  return {
    root,
    doors,
    draw,
    anchor,
    dispose,
    updateFurniture: fitted?.update,
    get selectable() {
      return fitted ? [...selectable, ...fitted.selectable()] : selectable
    },
    furniture: fitted?.mesh,
  }
}
