import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  SphereGeometry,
  SRGBColorSpace,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// All plan coordinates are millimetres from the north-west corner of A01.
// Three uses positive Y for height, positive Z for the south of the plan.
const W = 11200,
  D = 7600
const chalk = 0xfcfcf9,
  oak = 0xc2a98e,
  flax = 0xe6ddcd,
  slate = 0x4b6168
const mist = 0xbecfd1,
  sage = 0xa1bdb4,
  teal = 0x3f9f92,
  darkTeal = 0x09554f
const PI = Math.PI
type Rect = [x: number, z: number, width: number, depth: number]
const facade: Rect[] = [
  [0, 0, 920, 200],
  [3120, 0, 1500, 200],
  [6620, 0, 1230, 200],
  [8610, 0, 940, 200],
  [10550, 0, 650, 200],
  [0, 200, 200, 7200],
  [11000, 200, 200, 3750],
  [11000, 4950, 200, 2450],
  [0, 7400, 1250, 200],
  [5050, 7400, 2800, 200],
  [10050, 7400, 1150, 200],
]
const windows: Rect[] = [
  [920, 0, 2200, 200],
  [4620, 0, 2000, 200],
  [7850, 0, 760, 200],
  [9550, 0, 1000, 200],
  [1250, 7400, 3800, 200],
  [7850, 7400, 2200, 200],
]
const partitions: Rect[] = [
  [3880, 200, 120, 3720],
  [7300, 200, 120, 3720],
  [9040, 200, 120, 3220],
  [200, 3800, 2550, 120],
  [3650, 3800, 230, 120],
  [7420, 2560, 660, 120],
  [8880, 2560, 160, 120],
  [9160, 3300, 690, 120],
]
const furniture: Rect[] = [
  [220, 750, 2100, 1830],
  [260, 3210, 2190, 575],
  [260, 263, 458, 429],
  [260, 2670, 458, 429],
  [4020, 232, 395, 2280],
  [4770, 230, 1700, 665],
  [5375, 970, 470, 440],
  [7430, 210, 1600, 742],
  [7430, 1330, 445, 950],
  [8470, 1030, 532, 429],
  [9170, 210, 1820, 556],
  [10425, 766, 566, 2516],
  [9180, 2625, 654, 656],
  [204, 4620, 420, 2230],
  [3370, 4640, 900, 2380],
  [1850, 5280, 785, 1360],
  [7970, 5570, 1730, 905],
  [10500, 5340, 490, 1794],
]

/** Group furniture that moves together into a single vertex-coloured draw call. */
export class Parts {
  private pieces: BufferGeometry[] = []

  private place(geometry: BufferGeometry, x: number, z: number, y: number, color: number, angle: number) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (g !== geometry) geometry.dispose()
    g.deleteAttribute('uv')
    g.rotateY(angle)
    g.translate(x, y, z)
    const rgb = new Color(color)
    const vertices = g.getAttribute('position')
    const n = vertices.count
    const colours = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      // A little less bounce light reaches the bases of walls and cabinets.
      const bounce = 0.79 + 0.21 * Math.min(1, Math.max(vertices.getY(i), 0) / 920)
      colours[3 * i] = rgb.r * bounce
      colours[3 * i + 1] = rgb.g * bounce
      colours[3 * i + 2] = rgb.b * bounce
    }
    g.setAttribute('color', new Float32BufferAttribute(colours, 3))
    this.pieces.push(g)
  }

  box(
    x: number,
    z: number,
    y: number,
    w: number,
    d: number,
    h: number,
    color = chalk,
    bevel = 0,
    angle = 0,
  ) {
    const g = bevel
      ? new RoundedBoxGeometry(w, h, d, bevel > 40 ? 2 : 1, bevel)
      : new BoxGeometry(w, h, d)
    this.place(g, x + w / 2, z + d / 2, y + h / 2, color, angle)
  }

  disc(x: number, z: number, y: number, r: number, h: number, color = chalk) {
    this.place(new CylinderGeometry(r, r, h, 24), x, z, y + h / 2, color, 0)
  }

  plant(x: number, z: number, y: number, r: number) {
    this.disc(x, z, y, r * 0.56, r, flax)
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4
      const blade = new SphereGeometry(1, 8, 6)
      blade.scale(r * 0.62, r * 0.07, r * 0.26)
      blade.rotateZ(0.4 + i * 0.055)
      this.place(
        blade,
        x + Math.cos(a) * r * 0.43,
        z - Math.sin(a) * r * 0.43,
        y + (1.08 + i * 0.065) * r,
        i % 3 ? sage : 0x477964,
        a,
      )
    }
  }

  chair(x: number, z: number, angle: number) {
    this.disc(x, z, 0, 34, 436, slate)
    this.disc(x, z, 0, 148, 25, slate)
    this.box(x - 235, z - 220, 418, 470, 440, 115, sage, 55, angle)
    this.box(
      x - 226 + 206 * Math.sin(angle),
      z - 40 + 206 * Math.cos(angle),
      480,
      452,
      80,
      331,
      mist,
      38,
      angle,
    )
  }

  finish(scene: Group) {
    const combined = mergeGeometries(this.pieces)
    this.pieces.forEach((g) => g.dispose())
    const mesh = new Mesh(combined, new MeshLambertMaterial({ vertexColors: true }))
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }
}

const progress = (time: number, start: number, duration: number) =>
  Math.min(1, Math.max(0, (time - start) / duration))
const smooth = (time: number, start: number, duration: number) => {
  const v = progress(time, start, duration)
  return v * v * (3 - 2 * v)
}

// These textures are drawn once. The camera, partitions and hinged door are real meshes.
function overlay(
  parent: Group,
  width: number,
  depth: number,
  y: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
  resolution: number,
) {
  const canvas = document.createElement('canvas')
  canvas.width = resolution
  canvas.height = Math.round((resolution * depth) / width)
  const ctx = canvas.getContext('2d')!
  ctx.scale(resolution / width, canvas.height / depth)
  paint(ctx)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  const plane = new Mesh(new PlaneGeometry(width, depth), material)
  plane.rotation.x = -PI / 2
  plane.position.set(W / 2, y, D / 2)
  parent.add(plane)
  return material
}

function addFloor(root: Group) {
  const slab = new Parts()
  slab.box(-48, -48, -244, W + 96, D + 96, 239, chalk, 30)
  slab.box(-20, -20, -272, W + 40, D + 40, 34, 0x93acb0, 10)
  slab.box(0, 0, -9, W, D, 9, 0xf8f6ef)
  for (let i = 1; i < 21; i++) slab.box(200, 200 + i * 340, 0, 10800, 4, 1, 0xd4d1c7)
  slab.finish(root)

  overlay(
    root,
    16600,
    12700,
    -355,
    (ctx) => {
      // Offset the actual rectangle off the canvas so only its shadow is visible.
      ctx.fillStyle = '#153340'
      for (const [blur, opacity, dy] of [
        [29, 0.22, 260],
        [12, 0.12, 45],
      ]) {
        ctx.shadowColor = `rgba(25,56,65,${opacity})`
        ctx.shadowBlur = blur
        ctx.shadowOffsetX = 512
        ctx.fillRect(2700 - 16600, 2550 + dy, W, D)
      }
    },
    512,
  )

  const contact = overlay(
    root,
    W,
    D,
    2,
    (ctx) => {
      ctx.shadowColor = 'rgba(29,50,56,.46)'
      ctx.shadowBlur = 10
      ctx.fillStyle = '#486164'
      ctx.shadowOffsetX = 768
      const returns: Rect[] = [
        [4000, 3800, 800, 120],
        [6000, 3800, 1300, 120],
      ]
      for (const [x, z, w, d] of [...facade, ...partitions, ...windows, ...returns]) {
        ctx.fillRect(x - W, z, w, d)
      }
    },
    768,
  )
  const furnitureShadow = overlay(
    root,
    W,
    D,
    3,
    (ctx) => {
      ctx.shadowColor = 'rgba(33,52,61,.27)'
      ctx.shadowBlur = 16
      ctx.shadowOffsetX = 768
      for (const [x, z, w, d] of furniture) ctx.fillRect(x - W, z, w, d)
    },
    768,
  )

  const drawing = overlay(
    root,
    W,
    D,
    5,
    (ctx) => {
      ctx.fillStyle = '#fbfcfc'
      ctx.fillRect(0, 0, W, D)
      ctx.fillStyle = '#294752'
      for (const r of [...facade, ...partitions]) ctx.fillRect(...r)
      ctx.fillStyle = '#168875'
      ctx.fillRect(4000, 3800, 800, 120)
      ctx.fillRect(5700, 3800, 1600, 120)
      ctx.strokeStyle = '#446870'
      ctx.lineWidth = 18
      for (const [x, z, w, d] of windows) {
        ctx.strokeRect(x + 6, z + 8, w - 12, d - 16)
        ctx.strokeRect(x, z + 76, w, 48)
      }
      ctx.beginPath()
      ctx.moveTo(11000, 3950)
      ctx.arc(11000, 3950, 1000, PI, PI / 2, true)
      ctx.stroke()
      for (const x of [3650, 8880, 4800]) {
        const z = x === 8880 ? 2560 : 3800
        const radius = x === 8880 ? 800 : 900
        ctx.beginPath()
        ctx.moveTo(x, z)
        ctx.lineTo(x, z - radius)
        ctx.arc(x, z, radius, -PI / 2, x === 4800 ? 0 : -PI, x !== 4800)
        ctx.stroke()
      }
      ctx.lineWidth = 14
      ctx.strokeStyle = '#709092'
      for (const r of furniture) ctx.strokeRect(...r)
      ctx.strokeRect(1190, 4590, 3050, 2360)
      for (const x of [8380, 9260])
        for (const z of [5350, 6700]) ctx.strokeRect(x - 235, z - 220, 470, 440)
      for (const z of [830, 1700]) ctx.strokeRect(390, z, 515, 773)
    },
    1536,
  )
  return (time: number) => {
    drawing.opacity = 1 - smooth(time, 0.65, 1.12)
    contact.opacity = smooth(time, 0.58, 1.08)
    furnitureShadow.opacity = smooth(time, 1.88, 0.85)
  }
}

function addStructure(root: Group) {
  const walls = Array.from({ length: 5 }, () => new Parts())
  for (const [x, z, w, d] of facade) {
    const rank = z === 0 ? 0 : z === 7400 ? 3 : 1
    walls[rank].box(x, z, 0, w, d, [1500, 970, 0, 640][rank], chalk, 9)
  }
  for (const [x, z, w, d] of partitions) walls[2].box(x, z, 0, w, d, 1240, chalk, 8)
  for (const [x, z, w, d] of windows) {
    const h = z === 0 ? 1500 : 640
    const wall = walls[z === 0 ? 0 : 3]
    wall.box(x, z, 0, w, d, 330)
    wall.box(x - 12, z - 10, 330, w + 24, d + 20, 45, chalk, 9)
    for (const y of [375, h - 35]) walls[4].box(x, z + 80, y, w, 55, 35, slate)
    const n = w < 1500 ? 2 : w < 2500 ? 3 : 5
    for (let j = 0; j <= n; j++) walls[4].box(x + ((w - 40) * j) / n, z + 80, 375, 40, 55, h - 375, slate)
  }
  walls[2].box(3610, 2910, 0, 40, 890, 1190, oak, 6)
  walls[2].box(8840, 1770, 0, 40, 790, 1190, oak, 6)
  walls[2].box(10000, 3950, 0, 1000, 40, 1180, oak, 6)
  const parts = walls.map((p) => p.finish(root))
  return (time: number) => {
    parts.forEach((m, i) => {
      m.scale.y = 0.001 + 0.999 * smooth(time, 0.26 + i * 0.18, 1.05)
    })
  }
}

function addStudyDoor(root: Group) {
  const section = new Group()
  root.add(section)
  const wall = new Parts()
  wall.box(0, 3800, 0, 1000, 120, 1280, teal, 8)
  const left = wall.finish(section)
  left.position.x = 4000
  const right = left.clone()
  section.add(right)

  const frame = new Parts()
  for (const x of [-18, 882]) frame.box(x, 3770, 0, 36, 175, 1295, darkTeal)
  for (let i = 0; i < 24; i++) {
    const a = (i * PI) / 48
    frame.box(900 * Math.cos(a) - 9, 3800 - 900 * Math.sin(a) - 18, 7, 18, 36, 5, teal, 0, a)
  }
  const jamb = frame.finish(section)
  const leaf = new Parts()
  leaf.box(18, -25, 3, 856, 50, 1270, teal, 6)
  leaf.box(764, 20, 894, 22, 66, 22, slate)
  leaf.box(656, 80, 890, 132, 20, 29, slate, 5)
  const panel = leaf.finish(section)
  panel.position.z = 3800
  return (time: number) => {
    section.scale.y = 0.001 + 0.999 * smooth(time, 0.72, 1.05)
    const shift = smooth(time, 2.6, 0.9) * 300
    left.scale.x = (800 + shift) / 1000
    right.scale.x = (1600 - shift) / 1000
    right.position.x = 5700 + shift
    panel.position.x = jamb.position.x = 4800 + shift
    const idle = Math.max(0, time - 7) % 12
    const opening = smooth(time, 3.46, 1.2) - 0.85 * (smooth(idle, 0, 1.4) - smooth(idle, 1.9, 1.5))
    panel.rotation.y = (opening * PI) / 2
      return jamb.position.x - W / 2
  }
}

function bedroom(p: Parts) {
  p.box(260, 750, 0, 2030, 1820, 300, oak, 52)
  p.box(238, 746, 300, 2070, 1830, 210, chalk, 95)
  p.box(220, 726, 0, 116, 1860, 920, flax, 50)
  for (const z of [830, 1700]) p.box(390, z, 488, 515, 773, 163, chalk, 76, 0.04)
  p.box(946, 715, 477, 1380, 1900, 125, flax, 60)
  p.box(1000, 705, 570, 270, 1920, 80, chalk, 38)
  p.box(1890, 692, 593, 318, 1930, 54, sage, 26)
  for (const z of [262, 2670]) {
    p.box(250, z, 0, 458, 429, 372, oak, 36)
    p.disc(476, z + 208, 373, 106, 230)
  }
  for (let i = 0; i < 4; i++) p.box(260 + 549 * i, 3210, 0, 539, 575, 1170, flax, 8)
}

function study(p: Parts) {
  for (let i = 0; i < 6; i++) p.box(4020, 232 + i * 383, 0, 395, 378, 1020, oak, 7)
  p.box(4770, 230, 742, 1700, 665, 64, oak, 24)
  for (const x of [4820, 6320]) p.box(x, 280, 0, 90, 547, 742)
  p.box(5380, 429, 805, 506, 293, 23, mist)
  p.box(5380, 392, 820, 504, 18, 286, slate)
  p.chair(5610, 1190, 0)
  p.plant(6900, 635, 0, 236)
}

function kitchen(p: Parts) {
  p.box(7430, 210, 0, 1600, 742, 130, mist)
  p.box(7430, 951, 130, 1040, 25, 1030, mist)
  p.box(7430, 1330, 0, 445, 950, 770, oak)
  p.box(7460, 1450, 770, 380, 710, 128, chalk, 54)
  p.disc(7640, 1800, 894, 42, 7, slate)
  p.box(8470, 1030, 20, 532, 429, 435, chalk, 190)
  for (let i = 0; i < 4; i++) p.box(9170 + i * 452, 210, 0, 446, 556, 844, flax, 6)
  for (let i = 0; i < 5; i++) p.box(10425, 766 + 503 * i, 0, 566, 498, 845, flax, 6)
  p.box(9160, 209, 843, 1836, 585, 60)
  p.box(10405, 782, 843, 590, 2500, 60)
  p.box(9590, 275, 903, 665, 445, 15, slate)
  p.box(9610, 302, 917, 625, 392, 7, mist)
  p.box(10432, 1250, 903, 520, 840, 20, slate)
  for (const z of [1450, 1860]) p.disc(10699, z, 924, 138, 8, mist)
  p.box(9180, 2625, 0, 654, 656, 1200, mist, 18)
}

function living(p: Parts) {
  p.box(1190, 4590, 4, 3050, 2360, 23, flax)
  p.box(3370, 4640, 60, 900, 2380, 279, sage, 115)
  for (let i = 0; i < 3; i++) {
    p.box(3360, 4810 + i * 671, 302, 699, 655, 201, mist, 94)
    p.box(4020, 4820 + i * 667, 287, 206, 650, 473, sage, 100)
  }
  for (const z of [4620, 6830]) p.box(3380, z, 177, 888, 209, 415, mist, 88)
  for (const x of [2000, 2500]) for (const z of [5400, 6480]) p.disc(x, z, 20, 36, 270, slate)
  p.box(1850, 5280, 290, 785, 1360, 75, oak, 34)
  p.disc(2220, 5780, 371, 189, 45, flax)
  p.box(2120, 6130, 365, 244, 270, 52, mist, 5, -0.15)
  p.box(204, 4620, 0, 420, 2230, 392, oak, 8)
  p.box(355, 5050, 394, 61, 1420, 760, slate, 10)
  p.plant(640, 6935, 0, 306)
}

function dining(p: Parts) {
  p.box(7970, 5570, 719, 1730, 905, 73, oak, 33)
  for (const x of [8100, 9570]) for (const z of [5660, 6350]) p.disc(x, z, 0, 47, 719, oak)
  for (const x of [8380, 9260]) {
    p.chair(x, 5350, PI)
    p.chair(x, 6700, 0)
  }
  p.chair(7750, 6010, -PI / 2)
  p.chair(9910, 6010, PI / 2)
  for (const z of [5340, 5940, 6540]) p.box(10500, z, 0, 490, 594, 855, flax, 6)
  p.plant(8850, 6020, 790, 139)
}

export function houseModel() {
  const root = new Group()
  root.position.set(-W / 2, 0, -D / 2)
  const floor = addFloor(root)
  const walls = addStructure(root)
  const door = addStudyDoor(root)
  const rooms = [bedroom, study, kitchen, living, dining].map((build) => {
    const parts = new Parts()
    build(parts)
    return parts.finish(root)
  })
  let settled = false
  function update(time: number) {
    if (!settled || time < 3) {
      floor(time)
      walls(time)
      rooms.forEach((m, i) => {
        const v = progress(time, 1.16 + i * 0.193, 0.76)
        m.visible = v > 0
        m.position.y = 840 * (1 - v) ** 2
        m.material.opacity = Math.min(1, v * 2.7)
        m.material.transparent = m.material.opacity < 1
      })
      settled = time >= 3
    }
    return door(time)
  }
  return { root, update }
}
