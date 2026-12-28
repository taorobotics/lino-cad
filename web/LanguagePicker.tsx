import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Globe2 } from 'lucide-react'
import { languages, setLocale, t, useLocale, type Locale } from './i18n'
import './language.css'

const choices = Object.keys(languages) as Locale[]

export default function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const selected = useLocale()
  const [open, toggle] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const title = t('选择语言', '選擇語言', 'Language', '言語を選択')
  function close() {
    toggle(false)
    trigger.current?.focus()
  }
  useEffect(() => {
    if (!open) return
    const away = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) toggle(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])
  return (
    <div
      className={'lang-picker' + (compact ? ' compact' : '')}
      ref={box}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) toggle(false) }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation()
          close()
        }
        if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
          event.preventDefault()
          if (!open) toggle(true)
          requestAnimationFrame(() => {
            const group = Array.from(box.current?.querySelectorAll<HTMLButtonElement>('[data-lang]') ?? [])
            const i = group.findIndex(node => node === document.activeElement)
            const next = i === -1 ? choices.indexOf(selected) : (i + (event.key === 'ArrowDown' ? 1 : -1) + group.length) % group.length
            group[next]?.focus()
          })
        }
      }}
    >
      <button className="language" ref={trigger} title={title} aria-label={title + ' · ' + languages[selected].name}
        aria-expanded={open} onClick={() => toggle(!open)}>
        <Globe2 />
        {!compact && <><span>{languages[selected].name}</span><ChevronDown /></>}
      </button>
      {open && (
        <div className="language-list" role="group" aria-label={title}>
          {choices.map(code => (
            <button key={code} data-lang={code} lang={languages[code].tag} aria-pressed={selected === code}
              onClick={() => { setLocale(code); close() }}>
              {languages[code].name}
              {selected === code && <Check />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
