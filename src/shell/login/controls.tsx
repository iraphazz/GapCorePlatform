import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, Eye, EyeOff, Lock, type LucideIcon } from 'lucide-react'

/* Form controls shared by the sign-in and invitation screens. */

export type SubmitStatus = 'idle' | 'loading' | 'success'

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  icon: LucideIcon
  label: string
  error?: string
  trailing?: ReactNode
  hint?: ReactNode
  ref?: React.Ref<HTMLInputElement>
}

export function Field({ icon: Icon, label, error, trailing, hint, ref, ...input }: FieldProps) {
  const id = useId()
  return (
    <div className={`field ${error ? 'has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <div className="field__box">
        <Icon size={17} className="field__icon" />
        <input id={id} ref={ref} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : undefined} {...input} />
        {trailing}
      </div>
      <AnimatePresence initial={false}>
        {(error || hint) && (
          <motion.p
            key={error ? 'err' : 'hint'}
            id={`${id}-err`}
            className={error ? 'field__error' : 'field__hint'}
            initial={{ opacity: 0, y: -4, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -4, height: 0 }}
          >
            {error ?? hint}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

export function PasswordField({
  value,
  onChange,
  error,
  ref,
  label = 'Senha',
  autoComplete = 'current-password',
  placeholder = '••••••••',
}: {
  value: string
  onChange: (v: string) => void
  error?: string
  ref?: React.Ref<HTMLInputElement>
  label?: string
  autoComplete?: string
  placeholder?: string
}) {
  const [visible, setVisible] = useState(false)
  const [caps, setCaps] = useState(false)
  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.('CapsLock') ?? false)

  return (
    <Field
      ref={ref}
      icon={Lock}
      label={label}
      type={visible ? 'text' : 'password'}
      autoComplete={autoComplete}
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={checkCaps}
      onKeyUp={checkCaps}
      onBlur={() => setCaps(false)}
      error={error}
      hint={caps ? 'Caps Lock está ativado.' : undefined}
      trailing={
        <button
          type="button"
          className="field__action"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          aria-pressed={visible}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={visible ? 'off' : 'on'}
              initial={{ opacity: 0, scale: 0.6, rotate: -20 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.6, rotate: 20 }}
              transition={{ duration: 0.15 }}
            >
              {visible ? <EyeOff size={17} /> : <Eye size={17} />}
            </motion.span>
          </AnimatePresence>
        </button>
      }
    />
  )
}

/** Apple-style capsule switch. */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="toggle">
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className={`toggle__track ${checked ? 'is-on' : ''}`}>
        <motion.span className="toggle__knob" layout transition={{ type: 'spring', stiffness: 600, damping: 32 }} />
      </span>
      {label}
    </label>
  )
}

export function SubmitButton({
  status,
  idle = 'Entrar',
  busy = 'Entrando…',
}: {
  status: SubmitStatus
  idle?: string
  busy?: string
}) {
  return (
    <motion.button
      type="submit"
      className={`glass-btn glass-btn--primary login__submit is-${status}`}
      disabled={status !== 'idle'}
      whileTap={status === 'idle' ? { scale: 0.97 } : undefined}
      aria-live="polite"
    >
      <AnimatePresence mode="wait" initial={false}>
        {status === 'idle' && (
          <motion.span key="idle" className="login__submit-label" {...swap}>
            {idle} <ArrowRight size={17} />
          </motion.span>
        )}
        {status === 'loading' && (
          <motion.span key="loading" className="login__submit-label" {...swap}>
            <span className="spinner" aria-hidden /> {busy}
          </motion.span>
        )}
        {status === 'success' && (
          <motion.span key="success" className="login__submit-label" {...swap}>
            <motion.span
              className="login__check"
              initial={{ scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 18 }}
            >
              <Check size={16} strokeWidth={3} />
            </motion.span>
            Tudo certo!
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}

/** Google "G" mark, per Google's sign-in branding guidelines. */
export function GoogleLogo() {
  return (
    <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

const swap = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.18 },
}
