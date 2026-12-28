import { t, localMessage, layoutTitle } from './i18n'
import presets from '../backend/providers.json'
export { presets }
export interface Layout {
  width: number
  depth: number
  bedrooms: number
  bathrooms: number
  study: boolean
}
export interface Room {
  band: string
  id: string
  name: string
  area: number
  x: number
  y: number
  w: number
  h: number
}
export interface Door {
  axis?: 'x' | 'y'
  sx?: number
  sy?: number
  thick?: number
  id: string
  name: string
  roomId: string
  width: number
  left: number
  right: number
  maxWidth: number
  x: number
  y: number
}
export interface Plan extends Layout {
  kind?: 'trace'
  traceId?: string
  trace?: { mmPerPixel: number; paths: { detail: number[][][] } }
  rooms: Room[]
  doors: Door[]
  furniture?: FurniturePlacement[]
}
export interface FurniturePlacement {
  id?: string
  name?: string
  room: string
  kind: string
  x: number
  z: number
  /** On traced plans the fitted bounds are in mm after clockwise quarter turns. */
  w?: number
  d?: number
  turn?: number
  scale: number
  table: number
}
export type Footprint = { x: number; z: number; w: number; d: number }
export type FitMove = { id: string; dx: number; dz: number }
export type FitDrag = (id: string, dx: number, dz: number, phase: 'move' | 'end' | 'cancel') => void
export interface SceneData {
  floor?: number[]
  walls: (Footprint & { door?: string })[]
  windows: Footprint[]
  furniture: FurniturePlacement[]
}
export type Drawing = { svg: string; viewBox: number[]; count: number; scene: SceneData }
export type Mode = 'local' | 'ai'
export type Provider = keyof typeof presets | 'custom'
export type Credential = { model: string; key: string } & (
  | { provider: keyof typeof presets }
  | { provider: 'custom'; baseUrl: string }
)
export function providerName(id: Provider = 'deepseek') {
  if (id === 'custom') return t('自定义 API', '自訂 API', 'Custom API', 'カスタム API')
  if (id === 'dashscope') return t('阿里云百炼', '阿里雲百鍊', 'DashScope', 'DashScope')
  if (id === 'siliconflow') return t('硅基流动', '矽基流動', 'SiliconFlow', 'SiliconFlow')
  return presets[id].name
}
export interface Model {
  customBaseUrl?: string
  enabled: boolean
  name: string
  device: 'local' | 'external' | 'none'
  loading: boolean
}
export interface Message {
  role: 'assistant' | 'user'
  content: string
  source?: string
}
export type Command =
  | ({ op: 'create' } & Layout)
  | { op: 'move_furniture'; target: string; dx: number; dz: number }
  | { op: 'rotate_furniture'; target: string; turns: 1 | -1 | 2 }
  | { op: 'move_door'; target: string; delta: number }
  | { op: 'resize_door'; target: string; width: number }
  | { op: 'rename_room'; target: string; name: string }
  | { op: 'annotate' }
export interface Result {
  message: string
  plan?: Plan
  drawing?: Drawing
  source?: string
  adjusted?: boolean
  command?: Command
}
export interface Version {
  plan: Plan
  title: string
  time: number
}
export interface Project {
  id: string
  name: string
  versions: Version[]
  at: number
  messages: Message[]
  modified: number
}
export const sample: Layout = { width: 11200, depth: 7600, bedrooms: 1, bathrooms: 1, study: true }
export const example = '画一套开间 12 米、进深 8 米的两室一厅，带书房。'
export const newProject = (name = '未命名户型'): Project => ({
  id: crypto.randomUUID(),
  name,
  versions: [],
  at: -1,
  messages: [],
  modified: Date.now(),
})
const storeKey = 'dietu.v1.projects'
export function readProjects(): Project[] {
  try {
    const projects: Project[] = JSON.parse(localStorage.getItem(storeKey) || '[]') || []
    for (const project of projects) {
      const source = project.versions[0]?.plan
      if (!source?.trace || !source.traceId) continue
      for (const { plan } of project.versions) {
        if (plan.traceId === source.traceId) plan.trace ??= source.trace
      }
    }
    return projects
  } catch {
    return []
  }
}
export function storeProject(p: Project) {
  const list = readProjects().filter((item) => item.id !== p.id)
  // All door revisions refer to the same large set of pixel contours.
  // Keep one copy in R0 on disk. API requests and exports stay self-contained.
  const projects = [{ ...p, modified: Date.now() }, ...list].map((project) => {
    const source = project.versions[0]?.plan
    if (!source?.trace || !source.traceId) return project
    const versions = project.versions.map((v, i) =>
      i && v.plan.traceId === source.traceId ? { ...v, plan: { ...v.plan, trace: undefined } } : v,
    )
    return { ...project, versions }
  })
  localStorage.setItem(storeKey, JSON.stringify(projects))
}
export async function api<T = Result>(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
  access?: Credential,
): Promise<T> {
  if (import.meta.env.MODE === 'pages') {
    if (path === 'status') return { name: '', device: 'none', enabled: false, loading: false } as T
    if (access && !window.isSecureContext) throw Error('请使用 HTTPS 或 localhost 接入 API。')
    const { pagesApi } = await import('./pages')
    return pagesApi<T>(path, body, signal, access)
  }
  const headers: Record<string, string> = {
    'Content-Type': body instanceof File ? 'application/octet-stream' : 'application/json',
  }
  if (access && (path === 'chat' || path === 'check' || path.startsWith('trace/run?'))) {
    if (!window.isSecureContext) throw Error('请使用 HTTPS 或 localhost 接入 API。')
    headers.Authorization = 'Bearer ' + access.key
    headers['X-Lino-Provider'] = access.provider
    headers['X-Lino-Model'] = access.model
    if (access.provider === 'custom') headers['X-Lino-Base-Url'] = access.baseUrl
  }
  const response = await fetch(
    '/api/' + path,
    body === undefined
      ? { signal }
      : {
          signal,
          method: 'POST',
          headers,
          redirect: 'error',
          body: body instanceof File ? body : JSON.stringify(body),
        },
  )
  if (!response.ok) {
    const msg = (await response.json().catch(() => ({}))).detail
    throw Error(typeof msg === 'string' ? msg : '请求失败，请检查输入的数据与服务状态。')
  }
  if (path === 'export' || path === 'trace/export') return (await response.blob()) as T
  return await response.json()
}
export function saveFile(name: string, content: Blob) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(content)
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export function errorText(error: unknown) {
  if (import.meta.env.MODE === 'pages' && error instanceof TypeError)
    return t('无法加载浏览器绘图组件，请检查网络后刷新重试。','無法載入繪圖元件，請檢查網路並重試。','Check your connection and reload the drawing tools.','ネットワークを確認し、再読み込みしてください。')
  if (error instanceof TypeError) return t('无法连接绘图服务，请检查本地服务后重试。','無法連線至繪圖服務。','Could not connect to the drawing server.','描画サーバーに接続できません。')
  return error instanceof Error ? localMessage(error.message) : t('暂时无法处理，请稍后再试。','請稍後再試。','Please try again later.','後でもう一度お試しください。')
}
export function layoutName(p: Layout) {
  if ('kind' in p && p.kind === 'trace') return t('原图还原','原圖重建','Traced plan','図面トレース')
  return layoutTitle(p.bedrooms, p.bathrooms, p.study)
}
export type ViewMode = 'original' | 'overlay' | 'current'
export const layers: Record<string, string> = {
  wall: '墙体',
  door: '门与开启线',
  window: '窗户',
  furniture: '家具',
  dim: '尺寸标注',
  text: '房间与面积',
}
