import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react'

const pad = (n: number) => String(n).padStart(2, '0')
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)
const HOURS = Array.from({ length: 24 }, (_, i) => i)

/** "2026-11-05" (+ "T14:30") → parts, in local time. */
function parse(v: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v)
  if (!m) return null
  return { y: +m[1], mo: +m[2] - 1, d: +m[3], h: m[4] ? +m[4] : 9, mi: m[5] ? +m[5] : 0 }
}
const dayKey = (y: number, mo: number, d: number) => `${y}-${pad(mo + 1)}-${pad(d)}`

function label(v: string, withTime: boolean) {
  const p = parse(v)
  if (!p) return ''
  const date = new Date(p.y, p.mo, p.d)
  const today = new Date()
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  const day = same(date, today)
    ? 'Hoje'
    : same(date, tomorrow)
      ? 'Amanhã'
      : date
          .toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
          .replace(/\./g, '')
          .replace(/ de /g, ' ')
  return withTime ? `${day} · ${pad(p.h)}:${pad(p.mi)}` : day
}

interface Place {
  left: number
  top?: number
  bottom?: number
  up: boolean
}

/**
 * Liquid glass date (and time) picker — the platform's replacement for
 * <input type="date"> and "datetime-local". Values stay in the same formats
 * ("2026-11-05", "2026-11-05T14:30"), so it drops in where those were.
 * A glass bubble glides to the chosen day; months slide; arrows move the day,
 * PageUp/PageDown the month, Enter picks, Escape closes.
 */
export function GlassDatePicker({
  value,
  onChange,
  withTime = false,
  min,
  max,
  variant = 'field',
  placeholder = 'Escolher data',
  clearable = false,
  id,
  'aria-label': ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  withTime?: boolean
  min?: string
  max?: string
  variant?: 'field' | 'pill'
  placeholder?: string
  clearable?: boolean
  id?: string
  'aria-label'?: string
}) {
  const uid = useId()
  const btn = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<Place | null>(null)
  const now = new Date()
  const cur = parse(value)
  const [view, setView] = useState({ y: cur?.y ?? now.getFullYear(), mo: cur?.mo ?? now.getMonth() })
  const [dir, setDir] = useState(0)
  const [focus, setFocus] = useState(cur ? dayKey(cur.y, cur.mo, cur.d) : dayKey(now.getFullYear(), now.getMonth(), now.getDate()))

  const W = withTime ? 410 : 300
  const measure = useCallback(() => {
    const el = btn.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const H = 380
    const up = window.innerHeight - r.bottom < H && r.top > window.innerHeight - r.bottom
    const left = Math.min(Math.max(8, r.left), window.innerWidth - Math.min(W, window.innerWidth - 16) - 8)
    setPlace(up ? { left, bottom: window.innerHeight - r.top + 6, up } : { left, top: r.bottom + 6, up })
  }, [W])

  const show = () => {
    const p = parse(value)
    setView({ y: p?.y ?? now.getFullYear(), mo: p?.mo ?? now.getMonth() })
    setFocus(p ? dayKey(p.y, p.mo, p.d) : dayKey(now.getFullYear(), now.getMonth(), now.getDate()))
    setDir(0)
    measure()
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) btn.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!btn.current?.contains(t) && !pop.current?.contains(t)) close(false)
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

  // Keep the chosen hour and minute in view in the time columns.
  useLayoutEffect(() => {
    if (!open || !withTime) return
    pop.current?.querySelectorAll<HTMLElement>('.gdp-time [aria-selected="true"]').forEach((el) => el.scrollIntoView({ block: 'center' }))
  }, [open, withTime])

  const disabled = (k: string) => (!!min && k < min.slice(0, 10)) || (!!max && k > max.slice(0, 10))
  const emit = (k: string, h?: number, mi?: number) => {
    if (!withTime) return onChange(k)
    const p = parse(value)
    onChange(`${k}T${pad(h ?? p?.h ?? 9)}:${pad(mi ?? p?.mi ?? 0)}`)
  }
  const pickDay = (k: string) => {
    if (disabled(k)) return
    setFocus(k)
    emit(k)
    if (!withTime) close()
  }
  const month = (step: number) => {
    setDir(step)
    setView((v) => {
      const d = new Date(v.y, v.mo + step, 1)
      return { y: d.getFullYear(), mo: d.getMonth() }
    })
  }
  const moveFocus = (days: number) => {
    const p = parse(focus)!
    const d = new Date(p.y, p.mo, p.d + days)
    const k = dayKey(d.getFullYear(), d.getMonth(), d.getDate())
    setFocus(k)
    if (d.getMonth() !== view.mo || d.getFullYear() !== view.y) {
      setDir(days > 0 ? 1 : -1)
      setView({ y: d.getFullYear(), mo: d.getMonth() })
    }
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        show()
      }
      return
    }
    const keys: Record<string, () => void> = {
      ArrowLeft: () => moveFocus(-1),
      ArrowRight: () => moveFocus(1),
      ArrowUp: () => moveFocus(-7),
      ArrowDown: () => moveFocus(7),
      PageUp: () => moveFocus(-30),
      PageDown: () => moveFocus(30),
      Enter: () => pickDay(focus),
      ' ': () => pickDay(focus),
      Escape: () => close(),
    }
    if (keys[e.key]) {
      e.preventDefault()
      e.stopPropagation()
      keys[e.key]()
    } else if (e.key === 'Tab') close(false)
  }

  // The month grid: leading days of the previous month, then this month, to 6 weeks.
  const first = new Date(view.y, view.mo, 1)
  const cells = Array.from({ length: 42 }, (_, i) => new Date(view.y, view.mo, 1 - first.getDay() + i))
  const todayKey = dayKey(now.getFullYear(), now.getMonth(), now.getDate())
  const selKey = cur ? dayKey(cur.y, cur.mo, cur.d) : ''
  const text = label(value, withTime)

  return (
    <>
      <button
        ref={btn}
        id={id}
        type="button"
        className={`gsel gsel--${variant} gdp-trigger ${open ? 'is-open' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKey}
      >
        <CalendarDays size={15} className="gsel__chev" aria-hidden />
        <span className={`gsel__value ${text ? '' : 'is-empty'}`}>{text || placeholder}</span>
        {clearable && value && (
          <span
            role="button"
            tabIndex={-1}
            className="gdp-clear"
            aria-label="Limpar data"
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
            }}
          >
            <X size={13} />
          </span>
        )}
      </button>
      {createPortal(
        <AnimatePresence>
          {open && place && (
            <motion.div
              ref={pop}
              role="dialog"
              aria-label={ariaLabel ?? 'Escolher data'}
              className={`gsel-pop gdp ${withTime ? 'gdp--time' : ''}`}
              style={{ left: place.left, top: place.top, bottom: place.bottom, width: Math.min(W, window.innerWidth - 16) }}
              initial={{ opacity: 0, scale: 0.94, y: place.up ? 8 : -8, filter: 'blur(8px)' }}
              animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 0.96, y: place.up ? 6 : -6, filter: 'blur(6px)', transition: { duration: 0.14 } }}
              transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.7 }}
              onKeyDown={onKey}
            >
              <div className="gdp__cal">
                <div className="gdp__head">
                  <button type="button" className="gdp__nav" onClick={() => month(-1)} aria-label="Mês anterior">
                    <ChevronLeft size={16} />
                  </button>
                  <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                    <motion.b
                      key={`${view.y}-${view.mo}`}
                      custom={dir}
                      initial={{ opacity: 0, x: dir * 24, filter: 'blur(4px)' }}
                      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, x: dir * -24, filter: 'blur(4px)' }}
                      transition={{ duration: 0.22 }}
                    >
                      {MONTHS[view.mo]} {view.y}
                    </motion.b>
                  </AnimatePresence>
                  <button type="button" className="gdp__nav" onClick={() => month(1)} aria-label="Próximo mês">
                    <ChevronRight size={16} />
                  </button>
                </div>
                <div className="gdp__week" aria-hidden>
                  {WEEK.map((w, i) => (
                    <span key={i}>{w}</span>
                  ))}
                </div>
                <motion.div
                  key={`${view.y}-${view.mo}`}
                  className="gdp__grid"
                  role="grid"
                  initial={dir ? { opacity: 0, x: dir * 30 } : false}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                >
                  {cells.map((d) => {
                    const k = dayKey(d.getFullYear(), d.getMonth(), d.getDate())
                    const out = d.getMonth() !== view.mo
                    const off = disabled(k)
                    return (
                      <button
                        key={k}
                        type="button"
                        role="gridcell"
                        tabIndex={-1}
                        aria-selected={k === selKey}
                        aria-disabled={off || undefined}
                        className={`gdp__day ${out ? 'is-out' : ''} ${k === todayKey ? 'is-today' : ''} ${k === selKey ? 'is-selected' : ''} ${k === focus ? 'is-focus' : ''} ${off ? 'is-off' : ''}`}
                        onClick={() => pickDay(k)}
                        onPointerEnter={() => !off && setFocus(k)}
                      >
                        {k === selKey && <motion.span layoutId={`${uid}-day`} className="gdp__bubble" transition={{ type: 'spring', stiffness: 520, damping: 34 }} />}
                        <span>{d.getDate()}</span>
                      </button>
                    )
                  })}
                </motion.div>
                <div className="gdp__foot">
                  <button
                    type="button"
                    className="crm-link"
                    disabled={disabled(todayKey)}
                    onClick={() => {
                      setView({ y: now.getFullYear(), mo: now.getMonth() })
                      pickDay(todayKey)
                    }}
                  >
                    Hoje
                  </button>
                  {clearable && value && (
                    <button
                      type="button"
                      className="crm-link"
                      onClick={() => {
                        onChange('')
                        close()
                      }}
                    >
                      Limpar
                    </button>
                  )}
                  {withTime && (
                    <button type="button" className="glass-btn glass-btn--primary gdp__done" onClick={() => close()}>
                      Pronto
                    </button>
                  )}
                </div>
              </div>
              {withTime && (
                <div className="gdp-time" aria-label="Horário">
                  <span className="gdp-time__label">
                    <Clock size={12} /> Hora
                  </span>
                  <div className="gdp-time__cols">
                    <div className="gdp-time__col" role="listbox" aria-label="Hora">
                      {HOURS.map((h) => (
                        <button
                          key={h}
                          type="button"
                          role="option"
                          aria-selected={cur?.h === h}
                          className="gdp-time__opt"
                          onClick={() => emit(selKey || focus, h)}
                        >
                          {cur?.h === h && <motion.span layoutId={`${uid}-h`} className="gdp__bubble" transition={{ type: 'spring', stiffness: 520, damping: 34 }} />}
                          <span>{pad(h)}</span>
                        </button>
                      ))}
                    </div>
                    <div className="gdp-time__col" role="listbox" aria-label="Minutos">
                      {MINUTES.map((m) => (
                        <button
                          key={m}
                          type="button"
                          role="option"
                          aria-selected={cur?.mi === m}
                          className="gdp-time__opt"
                          onClick={() => emit(selKey || focus, undefined, m)}
                        >
                          {cur?.mi === m && <motion.span layoutId={`${uid}-m`} className="gdp__bubble" transition={{ type: 'spring', stiffness: 520, damping: 34 }} />}
                          <span>{pad(m)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
