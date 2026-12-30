import { t } from './i18n'
import { useEffect, useRef, useState, useContext, createContext, type ReactNode } from 'react'
import { ChevronDown, Cpu, Sparkles, X, Check, KeyRound } from 'lucide-react'
import { providerName, type Mode, type Model, type Credential, type Result } from './core'

export const Access = createContext<{
  access?: Credential
  configure: () => void
  reference: () => void
  openResult: (result: Result, name: string) => void
}>({ configure: () => {}, reference: () => {}, openResult: () => {} })

export function Brand({ onClick }: { onClick: () => void }) {
  return (
    <button className="brand" onClick={onClick} title={t('回到首页','回到首頁','Back to home','ホームに戻る')}>
      <img src={import.meta.env.BASE_URL + 'logo.svg'} alt="" />
      Lino CAD
    </button>
  )
}

type GlassMenuProps = {
  open: boolean
  className: string
  label?: string
  children: ReactNode
}

export function GlassMenu({ open, className, label, children }: GlassMenuProps) {
  const panel = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(open)
  // Keep the panel only for its exit animation. Reduced motion has no animations to wait for.
  useEffect(() => {
    if (open) {
      setMounted(true)
      return
    }
    if (!panel.current) return
    let cancelled = false
    const animations = panel.current.getAnimations().map(animation => animation.finished)
    Promise.allSettled(animations).then(() => { if (!cancelled) setMounted(false) })
    return () => { cancelled = true }
  }, [open])
  if (!open && !mounted) return null
  return (
    <div ref={panel} className={'glass-menu ' + className} inert={!open} role="group" aria-label={label}>
      {children}
    </div>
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
    access && access.provider !== 'deepseek'
      ? providerName(access.provider)
      : model.name === 'deepseek-flash'
        ? 'DeepSeek Flash'
        : model.name || t('接入自己的 API','接入自己的 API','Connect API','API 接続')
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
      onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) toggle(false) }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          toggle(false)
          ref.current?.querySelector('button')?.focus()
        }
      }}
    >
      <button className="choose" onClick={() => toggle(!open)} aria-expanded={open}>
        {mode === 'ai' ? <Sparkles /> : <Cpu />}
        <span>{mode === 'ai' ? title : t('规则模式','規則模式','Rules','ルール')}</span>
        <ChevronDown size={14} />
      </button>
      <GlassMenu open={open} className="floating-menu modes">
          {model.enabled && (
            <button
              onClick={() => {
                configure()
                toggle(false)
              }}
            >
              <div>
                {t('API 设置','API 設定','API settings','API 設定')}<small>{t('切换服务商、模型或清除密钥','切換服務商、模型或清除金鑰','Change provider, model or key','サービスやモデルの変更、キーの削除')}</small>
              </div>
              <KeyRound />
            </button>
          )}
          {(['ai', 'local'] as Mode[]).map((m) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => {
                if (m === 'ai' && !model.enabled) configure()
                else setMode(m)
                toggle(false)
              }}
            >
              <div>
                {m === 'ai' ? (model.enabled ? title : t('接入自己的 API','接入自己的 API','Connect API','API 接続')) : t('规则模式','規則模式','Rules','ルール')}
                <small>
                  {m === 'ai'
                    ? !model.enabled
                      ? t('推荐 LinoRoute，也可选择其他服务商。','推薦 LinoRoute，也可選擇其他服務商。','We recommend LinoRoute. Other providers are available.','LinoRoute がおすすめです。他のサービスも選べます。')
                      : access && access.provider !== 'deepseek'
                        ? access.model
                        : t('由 DeepSeek 官方处理对话和必要参数。','由 DeepSeek 官方處理對話和必要參數。','Chat and plan details go to DeepSeek.','会話と必要な数値を DeepSeek に送信します。')
                    : t('按规则识别常见中文指令，不调用 AI。','依規則辨識常用中文指令，無需 AI。','Use presets or Chinese commands without AI.','例文と中国語の定型指示に対応。AI は使用しません。')}
                </small>
              </div>
              {mode === m && <Check size={16} />}
            </button>
          ))}
      </GlassMenu>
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
          <button onClick={close} aria-label={t('关闭','關閉','Close','閉じる')}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
