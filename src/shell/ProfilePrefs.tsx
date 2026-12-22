import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'motion/react'
import { Check, X } from 'lucide-react'
import { ROLE_LABEL, type Session } from '@/core/auth'
import { setTheme, THEMES, useTheme } from '@/core/theme'

/** "Meu perfil": who you are and how the platform looks (theme picker). */
export function ProfilePrefs({ session, onClose }: { session: Session; onClose: () => void }) {
  const theme = useTheme()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <motion.div
      className="prefs"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.section
        className="prefs__panel glass glass--strong"
        role="dialog"
        aria-modal="true"
        aria-label="Meu perfil"
        initial={{ opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      >
        <header className="prefs__head">
          <span className="avatar avatar--sm">
            {session.picture ? <img src={session.picture} alt="" referrerPolicy="no-referrer" /> : session.initials}
          </span>
          <div>
            <b>{session.name}</b>
            <small>
              {session.email} · {ROLE_LABEL[session.role]}
            </small>
          </div>
          <button className="glass-btn glass-btn--icon" aria-label="Fechar" onClick={onClose}>
            <X size={16} />
          </button>
        </header>

        <h2 className="prefs__title">Aparência</h2>
        <p className="prefs__sub">Escolha como a plataforma aparece para você. A mudança é na hora.</p>

        <div className="prefs__themes" role="radiogroup" aria-label="Tema">
          {THEMES.map((t) => (
            <button
              key={t.id}
              role="radio"
              aria-checked={theme === t.id}
              className={`theme-card ${theme === t.id ? 'is-on' : ''}`}
              onClick={() => setTheme(t.id)}
            >
              <span className={`theme-prev theme-prev--${t.id}`} aria-hidden>
                <span className="theme-prev__dock">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="theme-prev__title" />
                <span className="theme-prev__card" style={{ left: 32 }} />
                <span className="theme-prev__card" style={{ left: 76 }} />
                <span className="theme-prev__card" style={{ left: 120 }} />
              </span>
              <span className="theme-card__name">
                {t.name}
                {theme === t.id && (
                  <span className="theme-card__check">
                    <Check size={13} strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className="theme-card__hint">{t.hint}</span>
            </button>
          ))}
        </div>

        <div className="prefs__foot">
          <button className="glass-btn glass-btn--primary" onClick={onClose}>
            Pronto
          </button>
        </div>
      </motion.section>
    </motion.div>,
    document.body,
  )
}
