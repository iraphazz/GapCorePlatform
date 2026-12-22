import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown } from 'lucide-react'

export interface GlassOption<T extends string = string> {
  value: T
  label: string
  /** Second line, smaller. */
  hint?: string
  icon?: ReactNode
  disabled?: boolean
}

interface Place {
  left: number
  width: number
  top?: number
  bottom?: number
  maxHeight: number
  up: boolean
}

const GAP = 6
const MAX_H = 320

/**
 * Liquid glass dropdown: the platform's replacement for <select>.
 *
 * The list opens in a frosted glass panel (portal, so modals and scrolling
 * panels never clip it), flips up near the bottom of the screen, and a glass
 * bubble glides to the option under the pointer or keyboard. Keyboard: arrows,
 * Home/End, Enter/Space to pick, Escape to close, letters to jump.
 */
export function GlassSelect<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = 'Escolher…',
  className = '',
  variant = 'pill',
  disabled,
  id,
  'aria-label': ariaLabel,
  title,
}: {
  value: T
  onChange: (v: T) => void
  options: GlassOption<T>[]
  placeholder?: string
  className?: string
  /** pill: toolbar capsule; field: fills a form field box; chip: small inline. */
  variant?: 'pill' | 'field' | 'chip'
  disabled?: boolean
  id?: string
  'aria-label'?: string
  title?: string
}) {
  const uid = useId()
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [place, setPlace] = useState<Place | null>(null)
  const typed = useRef({ text: '', at: 0 })
  const current = options.find((o) => o.value === value)

  const measure = useCallback(() => {
    const el = btn.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const below = window.innerHeight - r.bottom - GAP - 12
    const above = r.top - GAP - 12
    const want = Math.min(MAX_H, options.length * 40 + 12)
    const up = below < Math.min(want, 200) && above > below
    const width = Math.max(r.width, variant === 'chip' ? 200 : 180)
    const left = Math.min(Math.max(8, r.left), window.innerWidth - Math.max(width, 260) - 8)
    setPlace(
      up
        ? { left, width, bottom: window.innerHeight - r.top + GAP, maxHeight: Math.min(MAX_H, above), up }
        : { left, width, top: r.bottom + GAP, maxHeight: Math.min(MAX_H, Math.max(below, 160)), up },
    )
  }, [options.length, variant])

  const show = () => {
    if (disabled) return
    measure()
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }
  const close = (focus = true) => {
    setOpen(false)
    if (focus) btn.current?.focus()
  }
  const pick = (o: GlassOption<T>) => {
    if (o.disabled) return
    close()
    if (o.value !== value) onChange(o.value)
  }

  // Follow the trigger while the page scrolls or resizes; close on outside press.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!btn.current?.contains(t) && !list.current?.contains(t)) close(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, measure])

  // Keep the active option in view.
  useLayoutEffect(() => {
    if (!open || active < 0) return
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const move = (from: number, step: number) => {
    let i = from
    for (let n = 0; n < options.length; n++) {
      i = (i + step + options.length) % options.length
      if (!options[i].disabled) return i
    }
    return from
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        show()
      }
      return
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setActive((a) => move(a, 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setActive((a) => move(a, -1))
        break
      case 'Home':
        e.preventDefault()
        setActive(move(-1, 1))
        break
      case 'End':
        e.preventDefault()
        setActive(move(options.length, -1))
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        if (options[active]) pick(options[active])
        break
      case 'Escape':
        e.preventDefault()
        e.stopPropagation()
        close()
        break
      case 'Tab':
        close(false)
        break
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const now = Date.now()
          typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + e.key.toLowerCase(), at: now }
          const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
          const i = options.findIndex((o) => !o.disabled && norm(o.label).startsWith(norm(typed.current.text)))
          if (i >= 0) setActive(i)
        }
    }
  }

  return (
    <>
      <button
        ref={btn}
        id={id}
        type="button"
        className={`gsel gsel--${variant} ${open ? 'is-open' : ''} ${className}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${uid}-list` : undefined}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKey}
      >
        {current?.icon && <span className="gsel__icon">{current.icon}</span>}
        <span className={`gsel__value ${current ? '' : 'is-empty'}`}>{current ? current.label : placeholder}</span>
        <ChevronDown size={15} className="gsel__chev" aria-hidden />
      </button>
      {createPortal(
        <AnimatePresence>
          {open && place && (
            <motion.div
              ref={list}
              id={`${uid}-list`}
              role="listbox"
              aria-label={ariaLabel}
              tabIndex={-1}
              className={`gsel-pop ${place.up ? 'is-up' : ''}`}
              style={{ left: place.left, minWidth: place.width, top: place.top, bottom: place.bottom, maxHeight: place.maxHeight }}
              initial={{ opacity: 0, scale: 0.94, y: place.up ? 8 : -8, filter: 'blur(8px)' }}
              animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.96, y: place.up ? 6 : -6, filter: 'blur(6px)', transition: { duration: 0.14 } }}
              transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.7 }}
              onMouseLeave={() => setActive(-1)}
            >
              {options.map((o, i) => {
                const sel = o.value === value
                return (
                  <motion.div
                    key={o.value || `empty-${i}`}
                    data-i={i}
                    role="option"
                    aria-selected={sel}
                    aria-disabled={o.disabled || undefined}
                    className={`gsel-opt ${sel ? 'is-selected' : ''} ${o.disabled ? 'is-disabled' : ''}`}
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(i, 10) * 0.018, duration: 0.18 }}
                    onPointerEnter={() => !o.disabled && setActive(i)}
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => pick(o)}
                  >
                    {active === i && (
                      <motion.span layoutId={`${uid}-bubble`} className="gsel-bubble" transition={{ type: 'spring', stiffness: 600, damping: 38, mass: 0.6 }} />
                    )}
                    {o.icon && <span className="gsel-opt__icon">{o.icon}</span>}
                    <span className="gsel-opt__text">
                      {o.label}
                      {o.hint && <small>{o.hint}</small>}
                    </span>
                    {sel && <Check size={14} className="gsel-opt__check" />}
                  </motion.div>
                )
              })}
              {options.length === 0 && <p className="gsel-empty">Nada para escolher.</p>}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
