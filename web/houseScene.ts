import {
  DirectionalLight,
  HemisphereLight,
  Mesh,
  OrthographicCamera,
  VSMShadowMap,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three'
import { houseModel } from './houseModel'
import { houseMeasures } from './houseMeasures'

export function houseScene(host: HTMLElement) {
  const el = document.createElement('canvas')
  const context = el.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!context) throw new Error('WebGL2 unavailable')
  const renderer = new WebGLRenderer({ canvas: el, context, alpha: true })
  el.setAttribute('aria-hidden', 'true')
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  const scene = new Scene()
  const camera = new OrthographicCamera(-7200, 7200, 5760, -5760, 100, 60000)
  const sun = new DirectionalLight(0xfff8ef, 1.37)
  sun.position.set(-5000, 10000, -2800)
  sun.castShadow = true
  sun.shadow.mapSize.set(768, 768)
  Object.assign(sun.shadow.camera, {
    left: -7400,
    right: 7400,
    top: 7400,
    bottom: -7400,
    near: 100,
    far: 24500,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.radius = 12
  sun.shadow.blurSamples = 12
  sun.shadow.normalBias = 18
  sun.shadow.bias = -0.00025
  const fill = new DirectionalLight(0xeafaff, 0.69)
  fill.position.set(5, 4, 9)
  scene.add(sun, fill, new HemisphereLight(0xf5f9ff, 0xb9cccc, 1.94))
  const model = houseModel()
  const measures = houseMeasures(host)
  const projected = new Vector3()
  function point(x: number, y: number, z: number): [number, number] {
    projected.set(x,y,z).project(camera)
    return [500 * (1 + projected.x), 400 * (1 - projected.y)]
  }
  scene.add(model.root)
  host.appendChild(el)
  const radius = Math.hypot(8000, 17000)
  const angle = Math.atan2(8000, 17000)
  let previous = 0
  let aspect = 5 / 4
  let rebuildShadows = true
  function restoreShadows() {
    // Their textures were owned by the previous context.
    sun.shadow.map = null
    sun.shadow.mapPass = null
    rebuildShadows = true
  }
  el.addEventListener('webglcontextrestored', restoreShadows)

  function draw(time: number) {
    const f = Math.min(time / 4.6, 1)
    const ease = f * f * (3 - 2 * f)
    const drift = Math.max(0, time - 4.6)
    const azimuth = angle - 0.312 * (1 - ease) + 0.026 * Math.sin(drift * 0.46)
    camera.position.set(
      radius * Math.sin(azimuth),
      16700 + 22500 * (1 - ease),
      radius * Math.cos(azimuth),
    )
    camera.lookAt(0, 450, 0)
    const half = Math.max(7650, 6120 * aspect) + 530 * (1 - ease)
    camera.left = -half
    camera.right = half
    camera.top = half / aspect
    camera.bottom = -half / aspect
    camera.updateProjectionMatrix()
    const jamb = model.update(time)
    // Only door rotation changes shadows once the rooms have landed.
    const doorClock = Math.max(0, time - 7) % 12
    renderer.shadowMap.needsUpdate = rebuildShadows || time < 4.8 || (time > 7 && doorClock < 3.6)
    renderer.shadowMap.autoUpdate = false
    renderer.render(scene, camera)
    const w = -model.root.position.x + 48
    const d = -model.root.position.z + 48
    measures.place(
      point(-w,-272,d), point(w,-272,d), point(w,-272,-d),
      point(jamb,1295,0), Math.min(1,Math.max(0,(time - 2.25) / .35)),
    )
    if (host.matches('.house-still, .house-poster')) measures.poster()
    rebuildShadows = false
    previous = time
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    aspect = w / h
    renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2, 1700 / w))
    renderer.setSize(w, h, false)
    draw(previous)
  }
  const sizes = new ResizeObserver(resize)
  sizes.observe(host)
  resize()

  function dispose() {
    sizes.disconnect()
    el.removeEventListener('webglcontextrestored', restoreShadows)
    scene.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose()
        node.material.map?.dispose()
        node.material.dispose()
      }
    })
    sun.shadow.dispose()
    renderer.dispose()
    el.remove()
  }
  return { draw, dispose }
}
