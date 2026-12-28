import { Group, type Mesh, type MeshLambertMaterial, type BufferGeometry } from 'three'
import type { FurniturePlacement } from './core'
import { Parts } from './houseModel'
import { buildTraceItem } from './planFurniture'

type Pose = { x: number; z: number; width: number; depth: number; angle: number }
type Piece = {
  mesh: Mesh<BufferGeometry, MeshLambertMaterial>
  single: boolean
  target: Pose
  previous?: Pose
  entering?: boolean
}

const sequence = [
  'rug',
  'wardrobe',
  'kitchenette',
  'cooktop',
  'sink',
  'vanity',
  'toilet',
  'bed',
  'lounge',
  'tv',
  'sofa',
  'coffee',
  'dining',
]
const unit = 1000
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const arc = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))

/** The source specifies the post-rotation box, measured from its top left.
 * Normalize to a centered one-metre square to keep bounding spheres tight
 * while preserving the real cabinet and seat heights in millimetres. */
function pose(item: FurniturePlacement): Pose {
  const { w = 0, d = 0, turn = 0 } = item
  return {
    x: item.x + w / 2,
    z: item.z + d / 2,
    width: turn % 2 ? d : w,
    depth: turn % 2 ? w : d,
    angle: (-turn * Math.PI) / 2,
  }
}

function create(root: Group, item: FurniturePlacement, single: boolean, target: Pose) {
  const parts = new Parts()
  if (!buildTraceItem(parts, item, single)) return
  const mesh = parts.finish(root)
  mesh.name = item.room + '/' + item.kind
  mesh.userData.kind = item.kind
  if (item.id && item.kind !== 'rug') {
    mesh.userData.target = item.id
    mesh.userData.furniture = true
  }
  const geometry = mesh.geometry
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox!
  const w = max.x - min.x,
    d = max.z - min.z
  geometry.translate(-(min.x + max.x) / 2, 0, -(min.z + max.z) / 2)
  geometry.scale(unit / w, 1, unit / d)
  mesh.position.set(target.x, 0, target.z)
  mesh.scale.set(target.width / unit, 1, target.depth / unit)
  mesh.rotation.y = target.angle
  mesh.visible = false
  return mesh
}

export function traceFurniture(root: Group, items: FurniturePlacement[], ease: (t: number) => number) {
  let pieces = new Map<string, Piece>()
  function update(next: FurniturePlacement[], initial = false) {
    const nextPieces = new Map<string, Piece>()
    const occurrences = new Map<string, number>()
    const rank = (p: FurniturePlacement) => sequence.indexOf(p.kind)
    let changed = false
    for (const item of [...next].sort((a, b) => rank(a) - rank(b))) {
      const target = pose(item)
      if (!(target.width > 0 && target.depth > 0)) continue
      // Match the single-pillow symbol in backend/furniture_symbols.py.
      const single = item.kind === 'bed' && target.depth / target.width < 0.63
      const key = item.room + '/' + item.kind
      const n = occurrences.get(key) || 0
      occurrences.set(key, n + 1)
      const id = item.id || key + '/' + n
      const piece = pieces.get(id)
      if (piece && piece.single === single && piece.mesh.userData.kind === item.kind) {
        pieces.delete(id)
        const { target: old, mesh } = piece
        if (
          old.x !== target.x ||
          old.z !== target.z ||
          old.angle !== target.angle ||
          old.width !== target.width ||
          old.depth !== target.depth
        ) {
          piece.previous = {
            x: mesh.position.x,
            z: mesh.position.z,
            angle: mesh.rotation.y,
            width: mesh.scale.x * unit,
            depth: mesh.scale.z * unit,
          }
          piece.target = target
          changed = true
        }
        nextPieces.set(id, piece)
      } else {
        const mesh = create(root, item, single, target)
        if (!mesh) continue
        nextPieces.set(id, { mesh, single, target, entering: !initial })
        changed = true
      }
    }
    for (const { mesh } of pieces.values()) {
      root.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.dispose()
      changed = true
    }
    pieces = nextPieces
    return changed
  }

  function draw(time: number, factor: number, hidden: boolean, selected?: string, dragging = false) {
    let index = 0
    for (const piece of pieces.values()) {
      const { mesh, target, previous } = piece
      const delay = 2.68 + index++ / Math.max(1, pieces.size - 1)
      const landing = piece.entering ? factor : ease((time - delay) / 0.82)
      const lift = 810 * (1 - landing) ** 2
      mesh.visible = !hidden && landing > 0
      const hot = !!selected && mesh.userData.target === selected
      mesh.castShadow = landing > 0.25 && !(hot && dragging)
      mesh.material.color.setHex(hot ? 0x53e4d4 : 0xffffff)
      mesh.material.emissive.setHex(hot ? 0x004739 : 0)
      mesh.material.opacity = Math.min(1, landing * 2.4)
      mesh.material.transparent = mesh.material.opacity < 1
      mesh.position.y = lift
      if (previous) {
        mesh.position.x = mix(previous.x, target.x, factor)
        mesh.position.z = mix(previous.z, target.z, factor)
        mesh.scale.x = mix(previous.width, target.width, factor) / unit
        mesh.scale.z = mix(previous.depth, target.depth, factor) / unit
        mesh.rotation.y = previous.angle + arc(target.angle - previous.angle) * factor
        mesh.position.y += 140 * Math.sin(Math.PI * factor)
      }
      if (factor === 1) {
        piece.previous = undefined
        piece.entering = false
      }
    }
  }
  update(items, true)
  return {
    update,
    draw,
    mesh: (id: string) => pieces.get(id)?.mesh,
    selectable: () =>
      [...pieces.values()].map((piece) => piece.mesh).filter((mesh) => mesh.userData.furniture),
  }
}
