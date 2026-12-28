import {
  CanvasTexture,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Shape,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { Parts } from './houseModel'
import type { Door, Footprint, Plan, SceneData } from './core'

const chalk = 0xfcfcfa
const metal = 0x455c63
const PI = Math.PI

/** Orient the shared door assembly so +X goes from the hinge to the latch.
 * A vertical opening rotates local X onto +Z and local Z onto -X. */
export function traceDoor(parent: Group, door: Door) {
  const vertical = door.axis === 'y'
  const direction = (vertical ? door.sy : door.sx) ?? 1
  const sign = vertical ? -(door.sx ?? 1) : (door.sy ?? 1)
  const axis = (d: Door) => direction * (vertical ? d.y : d.x)
  const across = vertical ? -door.x : door.y
  const origin = new Group()
  if (vertical) origin.rotation.y = -PI / 2
  origin.scale.x = direction
  parent.add(origin)
  const d = door.thick || 120
  const z = across - d / 2
  const x = axis(door)
  const left = direction > 0 ? door.left : door.right
  const right = direction > 0 ? door.right : door.left
  const returns = [
    { x: x - door.width / 2 - left, z, w: left, d },
    { x: x + door.width / 2, z, w: right, d },
  ]
  const anchor = (u: number) =>
    new Vector3(vertical ? -across : direction * u, 1330, vertical ? direction * u : across)
  return { origin, axis, anchor, across, sign, returns }
}

function perimeter(plan: Plan, data: SceneData) {
  const { width: w, depth: d } = plan
  const points = data.floor && data.floor.length >= 6 ? data.floor : [0, 0, w, 0, w, d, 0, d]
  // The two paths use the same outline. Three rotates the extrusion into XZ.
  const shape = new Shape()
  const boundary = new Path2D()
  shape.moveTo(points[0], -points[1])
  boundary.moveTo(points[0], points[1])
  for (let i = 2; i + 1 < points.length; i += 2) {
    shape.lineTo(points[i], -points[i + 1])
    boundary.lineTo(points[i], points[i + 1])
  }
  shape.closePath()
  boundary.closePath()
  return { shape, boundary }
}

function drawInk(ctx: CanvasRenderingContext2D, data: SceneData, plan: Plan) {
  const source = plan.trace
  if (source?.paths?.detail) {
    ctx.save()
    ctx.scale(source.mmPerPixel, source.mmPerPixel)
    ctx.fillStyle = '#80999f'
    ctx.strokeStyle = '#80999f'
    ctx.lineWidth = 1
    for (const polygon of source.paths.detail) {
      ctx.beginPath()
      for (const ring of polygon) {
        ctx.moveTo(ring[0], ring[1])
        for (let i = 2; i < ring.length; i += 2) ctx.lineTo(ring[i], ring[i + 1])
        ctx.closePath()
      }
      ctx.fill('evenodd')
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.fillStyle = '#243f48'
  for (const r of data.walls) ctx.fillRect(r.x, r.z, r.w, r.d)
  ctx.lineWidth = 13
  ctx.strokeStyle = '#3b8796'
  for (const r of data.windows) {
    ctx.strokeRect(r.x, r.z, r.w, r.d)
    ctx.beginPath()
    if (r.w > r.d) {
      ctx.moveTo(r.x, r.z + r.d / 2)
      ctx.lineTo(r.x + r.w, r.z + r.d / 2)
    } else {
      ctx.moveTo(r.x + r.w / 2, r.z)
      ctx.lineTo(r.x + r.w / 2, r.z + r.d)
    }
    ctx.stroke()
  }
  ctx.strokeStyle = '#008477'
  for (const door of plan.doors) {
    const { x, y, sx = 1, sy = 1, width: r, thick = 120, left, right } = door
    const vertical = door.axis === 'y'
    const u = x - (vertical ? 0 : (sx * r) / 2)
    const v = y - (vertical ? (sy * r) / 2 : 0)
    if (vertical) {
      ctx.fillRect(x - thick / 2, y - r / 2 - left, thick, left)
      ctx.fillRect(x - thick / 2, y + r / 2, thick, right)
    } else {
      ctx.fillRect(x - r / 2 - left, y - thick / 2, left, thick)
      ctx.fillRect(x + r / 2, y - thick / 2, right, thick)
    }
    ctx.beginPath()
    ctx.moveTo(u, v)
    ctx.lineTo(u + (vertical ? sx * r : 0), v + (vertical ? 0 : sy * r))
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(u, v, r, sx > 0 ? 0 : PI, (sy * PI) / 2, sx !== sy)
    ctx.stroke()
  }
}

function slab(root: Group, plan: Plan, data: SceneData) {
  const { width: w, depth: d } = plan
  const { shape, boundary } = perimeter(plan, data)
  for (const [y, depth, color] of [
    [-212, 212, 0xf6f4eb],
    [-244, 32, 0x97adb0],
  ]) {
    const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false })
    geometry.rotateX(-PI / 2)
    const mesh = new Mesh(geometry, new MeshLambertMaterial({ color }))
    mesh.position.y = y
    mesh.receiveShadow = true
    root.add(mesh)
  }
  function surface(
    y: number,
    size: number,
    pad: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
  ) {
    const canvas = document.createElement('canvas')
    const W = w + 2 * pad,
      D = d + 2 * pad
    const scale = size / Math.max(W, D)
    canvas.width = Math.ceil(scale * W)
    canvas.height = Math.ceil(scale * D)
    const ctx = canvas.getContext('2d')!
    ctx.scale(canvas.width / W, canvas.height / D)
    ctx.translate(pad, pad)
    paint(ctx)
    const map = new CanvasTexture(canvas)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 4
    const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false })
    const plane = new Mesh(new PlaneGeometry(W, D), material)
    plane.rotation.x = -PI / 2
    plane.position.set(w / 2, y, d / 2)
    plane.renderOrder = y < 0 ? -2 : y < 4 ? -1 : 0
    root.add(plane)
    return material
  }
  // Offset the painted silhouette off-canvas so only the blurred shadow remains.
  surface(-292, 768, Math.max(w, d) * 0.21, (ctx) => {
    const offset = ctx.canvas.width * 2
    ctx.translate(-offset / ctx.getTransform().a, 0)
    ctx.shadowOffsetX = offset
    for (const [blur, alpha, shift] of [
      [28, 0.26, 14],
      [8, 0.2, 4],
    ]) {
      ctx.shadowBlur = blur
      ctx.shadowOffsetY = shift
      ctx.shadowColor = 'rgba(26,52,61,' + alpha + ')'
      ctx.fill(boundary)
    }
  })
  // Fine staggered joints and contact shading, clipped to the actual floor.
  surface(1.5, 1536, 0, (ctx) => {
    ctx.clip(boundary)
    const pitch = Math.max(180, d / 75),
      length = pitch * 8
    ctx.lineWidth = Math.max(3, pitch * 0.02)
    ctx.strokeStyle = 'rgba(144,126,98,.15)'
    for (let row = 0; row * pitch < d; row++) {
      for (let x = -((row * 3) % 8) * pitch; x < w; x += length) {
        ctx.fillStyle = 'rgba(181,142,94,' + (0.025 + 0.025 * Math.sin(row * 7 + x)) + ')'
        ctx.fillRect(x, row * pitch, length, pitch)
        ctx.strokeRect(x, row * pitch, length, pitch)
      }
    }
    ctx.shadowOffsetX = 2 * ctx.canvas.width
    ctx.shadowColor = 'rgba(43,56,69,.36)'
    ctx.shadowBlur = 14
    ctx.fillStyle = '#000'
    for (const r of [...data.walls, ...data.windows]) ctx.fillRect(r.x - 2 * w, r.z, r.w, r.d)
  })
  const paper = surface(4, 1536, 0, (ctx) => {
    ctx.fillStyle = '#f9fcfc'
    ctx.fill(boundary)
    drawInk(ctx, data, plan)
  })
  return paper
}

// Rectangles from the scan can be adjacent strips of the same window.
// Keep the individual sill outlines but give each opening one frame.
function openings(windows: Footprint[]) {
  const groups: Footprint[] = []
  for (const r of [...windows].sort((a, b) => b.w * b.d - a.w * a.d)) {
    const match = groups.find((g) => {
      if ((r.w > r.d * 2 && g.d > g.w) || (r.d > r.w * 2 && g.w > g.d)) return false
      const dx = Math.min(r.x + r.w, g.x + g.w) - Math.max(r.x, g.x)
      const dz = Math.min(r.z + r.d, g.z + g.d) - Math.max(r.z, g.z)
      if (dx < -0.1 || dz < -0.1) return false
      if (g.w > g.d) return dx > Math.min(g.w, r.w) * 0.7 && r.d < g.w * 0.5
      return dz > Math.min(g.d, r.d) * 0.7 && r.w < g.d * 0.5
    })
    if (match) {
      const x = Math.min(match.x, r.x),
        z = Math.min(match.z, r.z)
      match.w = Math.max(match.x + match.w, r.x + r.w) - x
      match.d = Math.max(match.z + match.d, r.z + r.d) - z
      match.x = x
      match.z = z
    } else groups.push({ ...r })
  }
  return groups
}

function glazing(frame: Parts, glass: Parts, r: Footprint, height: number) {
  const alongX = r.w >= r.d
  const length = Math.max(r.w, r.d),
    depth = Math.min(r.w, r.d)
  const sill = 315
  const pane = height - sill
  const bar = Math.min(36, length / 6)
  function piece(
    p: Parts,
    t: number,
    y: number,
    span: number,
    thickness: number,
    h: number,
    color: number,
  ) {
    const inset = (depth - thickness) / 2
    if (alongX) p.box(r.x + t, r.z + inset, y, span, thickness, h, color)
    else p.box(r.x + inset, r.z + t, y, thickness, span, h, color)
  }
  piece(glass, 0, sill + 8, length, 9, pane - 16, 0x96c8d4)
  for (const y of [sill, height - 33]) piece(frame, 0, y, length, 51, 33, metal)
  const count = Math.max(1, Math.min(15, Math.round(length / 850)))
  for (let i = 0; i <= count; i++) {
    piece(frame, ((length - bar) * i) / count, sill, bar, 49, pane, metal)
  }
}

export function traceHeight(z: number, depth: number) {
  // Cut the nearest exterior edge lower to preserve sight lines into the model.
  return z > depth * 0.88 ? 795 : 1220
}

export function traceShell(root: Group, plan: Plan, data: SceneData, ease: (t: number) => number) {
  const paper = slab(root, plan, data)
  const walls = Array.from({ length: 5 }, () => new Parts())
  const active = new Set<number>()
  const frame = new Parts(),
    glass = new Parts()
  function band(r: Footprint) {
    const phase = Math.max(0, Math.min(4, Math.floor(((r.z + r.d / 2) / plan.depth) * 5)))
    active.add(phase)
    return walls[phase]
  }
  for (const r of data.walls) {
    const h = traceHeight(r.z + r.d / 2, plan.depth)
    const p = band(r)
    p.box(r.x, r.z, 0, r.w, r.d, h, chalk)
    p.box(r.x - 3, r.z - 3, 0, r.w + 6, r.d + 6, 60, 0xe5e4da)
  }
  for (const r of data.windows) {
    const p = band(r)
    p.box(r.x, r.z, 0, r.w, r.d, 284, chalk)
    p.box(r.x, r.z, 284, r.w, r.d, 31, 0xd6deda)
  }
  for (const r of openings(data.windows)) {
    glazing(frame, glass, r, traceHeight(r.z + r.d / 2, plan.depth))
  }
  const groups = [...active].map((i) => ({ mesh: walls[i].finish(root), i }))
  const frames = data.windows.length ? frame.finish(root) : undefined
  const panes = data.windows.length ? glass.finish(root) : undefined
  if (panes) {
    panes.castShadow = false
    panes.material.transparent = true
    panes.material.depthWrite = false
    panes.material.opacity = 0.32
  }
  return (time: number, hidden: Set<string>) => {
    paper.opacity = 1 - ease((time - 0.5) / 1.12)
    paper.visible = paper.opacity > 0
    groups.forEach(({ mesh, i }) => {
      const progress = ease((time - 0.45 - i * 0.16) / 1.12)
      mesh.visible = progress > 0 && !hidden.has('wall')
      mesh.scale.y = Math.max(0.001, progress)
    })
    if (frames && panes) {
      const progress = ease((time - 1.72) / 0.96)
      frames.visible = panes.visible = progress > 0 && !hidden.has('window')
      frames.scale.y = panes.scale.y = Math.max(0.001, progress)
      panes.material.opacity = 0.32 * progress
    }
  }
}
