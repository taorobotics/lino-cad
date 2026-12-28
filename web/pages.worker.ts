import type { PyodideInterface, loadPyodide } from 'pyodide'
import type { Credential } from './core'

type Job = {
  id: number
  path: string
  body?: { plan?: { kind?: string } }
  bytes?: Uint8Array
  access?: Credential
  engine: string
}

const scope = self as unknown as {
  importScripts: (url: string) => void
  loadPyodide: typeof loadPyodide
  linoSignal?: AbortSignal
  postMessage: (message: unknown, transfer?: Transferable[]) => void
}
let runtime: PyodideInterface | undefined
let hasDxf = false

async function archive(py: PyodideInterface, url: string) {
  const response = await fetch(url)
  if (!response.ok) throw Error('无法下载绘图组件')
  py.unpackArchive(await response.arrayBuffer(), 'zip', { extractDir: '/home/pyodide' })
}

async function initialize(engine: string) {
  scope.importScripts(engine + 'pyodide.js')
  const py = await scope.loadPyodide({ indexURL: engine })
  await Promise.all([py.loadPackage('pydantic'), archive(py, engine + 'backend.zip')])
  py.runPython('from backend.pages import dispatch')
  return py
}

async function handle(job: Job, signal: AbortSignal) {
  const { id, path, body, bytes, access, engine } = job
  let computing = false
  try {
    const py = (runtime ??= await initialize(engine))
    signal.throwIfAborted()
    if ((path.startsWith('trace/') && path !== 'trace/export') || body?.plan?.kind === 'trace') {
      await py.loadPackage(['opencv-python', 'pillow'])
    }
    if (!hasDxf && ['export', 'trace/export', 'reference'].includes(path)) {
      await Promise.all([py.loadPackage('numpy'), archive(py, engine + 'dxf.zip')])
      hasDxf = true
    }
    signal.throwIfAborted()
    scope.linoSignal = signal
    computing = true
    const dispatch = py.globals.get('dispatch')
    try {
      const result = await dispatch(path, JSON.stringify(body ?? {}), bytes, JSON.stringify(access ?? null))
      if (typeof result === 'string') {
        scope.postMessage({ id, ...JSON.parse(result) })
      } else {
        try {
          const data: Uint8Array = result.toJs()
          scope.postMessage({ id, value: data }, [data.buffer])
        } finally {
          result.destroy()
        }
      }
    } finally {
      dispatch.destroy()
    }
  } catch {
    if (!signal.aborted) scope.postMessage({
      id,
      error: computing
        ? '浏览器绘图失败，请检查图纸或使用自托管版。'
        : '绘图组件加载失败，请检查网络后刷新重试。',
    })
  } finally {
    scope.linoSignal = undefined
  }
}

// One interpreter per tab. Never switch a request's signal while it is running.
const jobs = new Map<number, AbortController>()
let queue = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<Job & { cancel?: boolean }>) => {
  if (data.cancel) {
    jobs.get(data.id)?.abort()
    return
  }
  const controller = new AbortController()
  jobs.set(data.id, controller)
  queue = queue.then(async () => {
    if (!controller.signal.aborted) await handle(data, controller.signal)
    jobs.delete(data.id)
  })
}
