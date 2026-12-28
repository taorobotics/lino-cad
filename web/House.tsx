import { t } from './i18n'
import { useEffect, useRef } from 'react'
import './house.css'
import { houseMeasures } from './houseMeasures'

interface HouseProps {
  paused: boolean
  replay: number
  onOpen: () => void
}

/** The renderer owns its animation clock. React only sends transport commands. */
export default function House({ paused, replay, onOpen }: HouseProps) {
  const host = useRef<HTMLButtonElement>(null)
  const transport = useRef<(playbackPaused: boolean, version: number) => void>(() => {})

  useEffect(() => {
    const button = host.current!
    const measures = houseMeasures(button)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let alive = true
    let loading = false
    let onScreen = false
    let stopped = false
    let version = 0
    let allowMotion = !reduce.matches
    let frame = 0
    let last = 0
    let elapsed = 0
    let scene: ReturnType<typeof import('./houseScene').houseScene> | undefined
    let contextLost = false

    function tick(now: number) {
      // Keep the fully assembled model calm and cheap while it is idle.
      if (elapsed < 5 || now - last >= 1000 / 30 - 1) {
        if (last) elapsed += Math.min(0.1, (now - last) / 1000)
        last = now
        scene!.draw(elapsed)
      }
      frame = requestAnimationFrame(tick)
    }

    function sync() {
      cancelAnimationFrame(frame)
      last = 0
      if (!alive || contextLost || !allowMotion || !onScreen || document.hidden) return
      if (!scene && !loading) {
        loading = true
        import('./houseScene')
          .then(({ houseScene }) => {
            if (!alive) return
            scene = houseScene(button)
            if (stopped) elapsed = 5
            scene.draw(elapsed)
            button.classList.add('house-ready')
            sync()
          })
          .catch(() => {
            // A browser without WebGL2 still has the matching pre-rendered model.
            if (alive) {
              button.classList.add('house-poster')
              measures.poster()
            }
          })
      }
      if (scene && !stopped) frame = requestAnimationFrame(tick)
    }

    function motionChange() {
      allowMotion = !reduce.matches
      button.classList.toggle('house-still', !allowMotion)
      if (!allowMotion) measures.poster()
      else scene?.draw(elapsed)
      sync()
    }
    function updateContext(event: Event) {
      contextLost = event.type === 'webglcontextlost'
      button.classList.toggle('house-poster', contextLost)
      if (contextLost) measures.poster()
      // Three rebuilds its rendering state in the canvas event handler.
      queueMicrotask(() => {
        if (alive && !contextLost) scene?.draw(elapsed)
        sync()
      })
    }
    const observer = new IntersectionObserver((entries) => {
      onScreen = entries[0].isIntersecting
      sync()
    })
    observer.observe(button)
    document.addEventListener('visibilitychange', sync)
    reduce.addEventListener('change', motionChange)
    button.addEventListener('webglcontextlost', updateContext, true)
    button.addEventListener('webglcontextrestored', updateContext, true)
    motionChange()
    transport.current = (nextPaused, nextReplay) => {
      if (nextReplay !== version) {
        version = nextReplay
        elapsed = 0
        allowMotion = true
        button.classList.remove('house-still')
        scene?.draw(elapsed)
      }
      stopped = nextPaused
      sync()
    }
    return () => {
      alive = false
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      reduce.removeEventListener('change', motionChange)
      button.removeEventListener('webglcontextlost', updateContext, true)
      button.removeEventListener('webglcontextrestored', updateContext, true)
      cancelAnimationFrame(frame)
      scene?.dispose()
    }
  }, [])

  useEffect(() => {
    transport.current(paused, replay)
  }, [paused, replay])

  return (
    <button ref={host} type="button" className="house-view" aria-label={t('打开示例户型','開啟範例格局','Open sample layout','サンプルの間取りを開く')} onClick={onOpen} />
  )
}
