import { useEffect, useRef, useState, useContext, createContext, type ReactNode } from 'react'
import { ChevronDown, Cpu, Sparkles, X, Check, KeyRound } from 'lucide-react'
import type { Mode, Model, Credential, Result } from './core'

export const Access = createContext<{
  access?: Credential
  configure: () => void
  reference: () => void
  openResult: (result: Result, name: string) => void
}>({ configure: () => {}, reference: () => {}, openResult: () => {} })

export function Brand({ onClick }: { onClick: () => void }) {
  return (
    <button className="brand" onClick={onClick} title="回到首页">
      <img src={import.meta.env.BASE_URL + 'logo.svg'} alt="" />
      Lino CAD
    </button>
  )
}

export function ModeChoice({
  model,
  mode,
  setMode,
}: {
  model: Model
  mode: Mode
  setMode: (m: Mode) => void
}) {
  const [open, toggle] = useState(false)
  const { access, configure } = useContext(Access)
  const title =
    access?.provider === 'linoroute'
      ? 'LinoRouteAPI'
      : model.name === 'deepseek-flash'
        ? 'DeepSeek Flash'
        : model.name || '接入自己的 API'
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) toggle(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])
  return (
    <div
      ref={ref}
      className="choice"
      onKeyDown={(e) => {
        if (e.key === 'Escape') toggle(false)
      }}
    >
      <button className="choose" onClick={() => toggle(!open)} aria-expanded={open}>
        {mode === 'ai' ? <Sparkles /> : <Cpu />}
        <span>{mode === 'ai' ? title : '规则模式'}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="floating-menu modes">
          {model.enabled && (
            <button
              onClick={() => {
                configure()
                toggle(false)
              }}
            >
              <div>
                API 设置<small>切换服务商、模型或清除密钥</small>
              </div>
              <KeyRound />
            </button>
          )}
          {(['ai', 'local'] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => {
                if (m === 'ai' && !model.enabled) configure()
                else setMode(m)
                toggle(false)
              }}
            >
              <div>
                {m === 'ai' ? (model.enabled ? title : '接入自己的 API') : '规则模式'}
                <small>
                  {m === 'ai'
                    ? !model.enabled
                      ? '支持 LinoRouteAPI 与 DeepSeek 官方。'
                      : access?.provider === 'linoroute'
                        ? access.model
                        : '由 DeepSeek 官方处理对话和必要参数。'
                    : '按规则识别常见中文指令，不调用 AI。'}
                </small>
              </div>
              {mode === m && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog-body">
        <div className="dialog-title">
          <h3>{title}</h3>
          <button onClick={close} aria-label="关闭">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
