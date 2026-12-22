import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { MessageCircle, Phone, Sparkles, Star, X } from 'lucide-react'
import { initialsOf } from '@/core/auth'
import { ApiError } from '@/core/api'
import { GlassDatePicker } from '@/ui/GlassDatePicker'
import { GlassSelect } from '@/ui/GlassSelect'
import { SOURCE_LABEL, whatsappLink, type Person } from './api'

export const errMessage = (err: unknown) => (err instanceof ApiError ? err.message : 'Algo deu errado. Tente novamente.')

/** Closes on Escape. */
function useEscape(onClose: () => void, active = true) {
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, active])
}

/* ── Janela (modal) e painel lateral ───────────────────────────────────── */

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
  backdropCloses = true,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  /** false for forms: a stray click outside must not throw the typing away. */
  backdropCloses?: boolean
}) {
  useEscape(onClose, open)
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="crm-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={backdropCloses ? onClose : undefined}
        >
          <motion.div
            role="dialog"
            aria-modal
            className={`crm-modal glass glass--strong ${wide ? 'crm-modal--wide' : ''}`}
            initial={{ opacity: 0, y: 30, scale: 0.96, filter: 'blur(10px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: 20, scale: 0.97, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <header className="crm-modal__head">
              <div>
                <h2>{title}</h2>
                {subtitle && <p>{subtitle}</p>}
              </div>
              <button className="glass-btn glass-btn--icon" onClick={onClose} aria-label="Fechar">
                <X size={16} />
              </button>
            </header>
            <div className="crm-modal__body">{children}</div>
            {footer && <footer className="crm-modal__foot">{footer}</footer>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

export function Drawer({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  useEscape(onClose, open)
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="crm-overlay crm-overlay--side" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.aside
            role="dialog"
            aria-modal
            aria-label={label}
            className="crm-drawer glass glass--strong"
            initial={{ x: 60, opacity: 0, filter: 'blur(10px)' }}
            animate={{ x: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ x: 60, opacity: 0, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {children}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}

/* ── Campos ────────────────────────────────────────────────────────────── */

interface InputProps {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  hint?: ReactNode
  error?: string
  type?: string
  autoFocus?: boolean
  inputMode?: 'text' | 'tel' | 'numeric' | 'email' | 'decimal' | 'url'
  /** Integration that filled this field automatically (shows a ✨ badge). */
  filledBy?: string
  onBlur?: () => void
  trailing?: ReactNode
  maxLength?: number
  list?: string
}

export function Input({ label, value, onChange, hint, error, filledBy, trailing, ...rest }: InputProps) {
  const id = useId()
  return (
    <div className={`crm-field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>
        {label}
        {filledBy && <AutoBadge source={filledBy} />}
      </label>
      <div className="crm-field__box">
        <input id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} {...rest} />
        {trailing}
      </div>
      {error ? <p className="crm-field__error">{error}</p> : hint ? <p className="crm-field__hint">{hint}</p> : null}
    </div>
  )
}

export function TextArea({ label, value, onChange, placeholder, rows = 3 }: { label?: string; value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  const id = useId()
  return (
    <div className="crm-field">
      {label && <label htmlFor={id}>{label}</label>}
      <div className="crm-field__box crm-field__box--area">
        <textarea id={id} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  )
}

export function Select({
  label,
  value,
  onChange,
  options,
  empty = 'Nenhum',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  empty?: string | null
}) {
  const id = useId()
  return (
    <div className="crm-field">
      <label htmlFor={id}>{label}</label>
      <div className="crm-field__box">
        <GlassSelect id={id} variant="field" value={value} onChange={onChange} aria-label={label} options={empty !== null ? [{ value: '', label: empty }, ...options] : options} />
      </div>
    </div>
  )
}

/** Data (ou data e hora) com o calendário de vidro. Same value formats as the native inputs. */
export function DateField({ label, value, onChange, withTime, hint, clearable = true }: { label: string; value: string; onChange: (v: string) => void; withTime?: boolean; hint?: ReactNode; clearable?: boolean }) {
  const id = useId()
  return (
    <div className="crm-field">
      <label htmlFor={id}>{label}</label>
      <div className="crm-field__box">
        <GlassDatePicker id={id} variant="field" value={value} onChange={onChange} withTime={withTime} clearable={clearable && !withTime} aria-label={label} placeholder={withTime ? 'Escolher dia e hora' : 'Escolher data'} />
      </div>
      {hint && <p className="crm-field__hint">{hint}</p>}
    </div>
  )
}

/** R$ input that types like a cash register: 1 → 0,01 → 0,15 → 1,50. */
export function MoneyInput({ label, cents, onChange, hint }: { label: string; cents: number; onChange: (c: number) => void; hint?: ReactNode }) {
  const text = cents ? (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : ''
  return (
    <Input
      label={label}
      value={text}
      inputMode="numeric"
      placeholder="0,00"
      hint={hint}
      onChange={(v) => onChange(Math.min(Number(v.replace(/\D/g, '') || 0), 99_999_999_999))}
      trailing={<span className="crm-field__prefix">R$</span>}
    />
  )
}

/** Pick one option by tapping a chip — friendlier than a dropdown for short lists. */
export function ChipPicker({
  label,
  value,
  onChange,
  options,
  allowNone = true,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  allowNone?: boolean
}) {
  return (
    <div className="crm-field">
      <span className="crm-field__label">{label}</span>
      <div className="crm-chips" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            className={`crm-chip ${value === o.value ? 'is-on' : ''}`}
            onClick={() => onChange(value === o.value && allowNone ? '' : o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Stars({ value, onChange, size = 18 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  const [hover, setHover] = useState(0)
  const shown = hover || value
  return (
    <span className={`crm-stars ${onChange ? 'is-edit' : ''}`} onMouseLeave={() => setHover(0)} aria-label={`${value} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button
            key={n}
            type="button"
            aria-label={`${n} ${n === 1 ? 'estrela' : 'estrelas'}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => onChange(n === value ? 0 : n)}
          >
            <Star size={size} className={n <= shown ? 'is-on' : ''} />
          </button>
        ) : (
          <Star key={n} size={size} className={n <= shown ? 'is-on' : ''} />
        ),
      )}
    </span>
  )
}

/** ✨ "Preenchido pela Receita Federal". */
export function AutoBadge({ source }: { source: string }) {
  return (
    <span className="crm-auto" title={`Preenchido automaticamente por ${SOURCE_LABEL[source] ?? source}`}>
      <Sparkles size={11} /> {SOURCE_LABEL[source] ?? source}
    </span>
  )
}

export function Avatar({ person, size = 26 }: { person: Person | null; size?: number }) {
  if (!person) return null
  return (
    <span className="crm-avatar" style={{ width: size, height: size }} title={person.name}>
      {person.picture ? <img src={person.picture} alt="" referrerPolicy="no-referrer" /> : initialsOf(person.name)}
    </span>
  )
}

/** WhatsApp and phone buttons for a number. */
export function ReachButtons({ phone, compact }: { phone?: string; compact?: boolean }) {
  const wa = whatsappLink(phone)
  if (!wa || !phone) return null
  return (
    <span className="crm-reach" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <a className={`crm-reach__btn crm-reach__btn--wa ${compact ? 'is-compact' : ''}`} href={wa} target="_blank" rel="noreferrer" title="Abrir no WhatsApp">
        <MessageCircle size={compact ? 14 : 15} />
        {!compact && 'WhatsApp'}
      </a>
      {!compact && (
        <a className="crm-reach__btn" href={`tel:+${phone.length <= 11 ? '55' : ''}${phone}`} title="Ligar">
          <Phone size={15} /> Ligar
        </a>
      )}
    </span>
  )
}

/** Debounced value, for search-as-you-type. */
export function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const t = window.setTimeout(() => setV(value), ms)
    return () => window.clearTimeout(t)
  }, [value, ms])
  return v
}
