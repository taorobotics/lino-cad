import type { Credential } from './core'

let worker: Worker | undefined
let next = 0
const pending = new Map<number, (value: unknown, error?: string) => void>()

function connect() {
  const instance = new Worker(new URL('./pages.worker.ts', import.meta.url))
  instance.onmessage = ({ data: { id, value, error } }) => pending.get(id)?.(value, error)
  instance.onerror = () => {
    instance.terminate()
    worker = undefined
    for (const finish of pending.values()) finish(undefined, '无法启动浏览器绘图引擎，请刷新重试。')
  }
  return instance
}

export async function pagesApi<T>(path: string, body?: unknown, signal?: AbortSignal, access?: Credential) {
  let bytes: Uint8Array | undefined
  let pages = 1
  const page = Number(new URLSearchParams(path.split('?')[1]).get('page') || 1)
  if (body instanceof File) {
    const limit = path === 'reference' ? 4 : 24
    if (body.size > limit * 1024 * 1024) throw Error('文件不能超过 ' + limit + ' MiB。')
    if (path.startsWith('trace/') && (await body.slice(0, 5).text()) === '%PDF-') {
      const { rasterizePdf } = await import('./pagesPdf')
      ;({ bytes, pages } = await rasterizePdf(body, page))
    } else {
      bytes = new Uint8Array(await body.arrayBuffer())
    }
    body = undefined
  }
  signal?.throwIfAborted()
  const instance = (worker ??= connect())
  const id = ++next
  const engine = new URL(import.meta.env.BASE_URL + 'engine/', document.baseURI).href
  return new Promise<T>((resolve, reject) => {
    function cancel() {
      pending.delete(id)
      instance.postMessage({ id, cancel: true })
      reject(signal?.reason)
    }
    signal?.addEventListener('abort', cancel, { once: true })
    pending.set(id, (value, error) => {
      pending.delete(id)
      signal?.removeEventListener('abort', cancel)
      if (error) return reject(Error(error))
      if (value instanceof Uint8Array) value = new Blob([value as Uint8Array<ArrayBuffer>], { type: 'application/dxf' })
      if (path.startsWith('trace/preview')) value = { ...(value as object), page, pages }
      resolve(value as T)
    })
    instance.postMessage({ id, engine, path, body, bytes, access }, bytes ? [bytes.buffer] : [])
  })
}
