import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, Info } from 'lucide-react'
import { useShell } from '@/core/shell'

export function Toasts() {
  const { toasts, dismissToast } = useShell()
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const Icon = t.icon ?? (t.tone === 'success' ? CheckCircle2 : Info)
          return (
            <motion.div
              layout
              key={t.id}
              role="button"
              tabIndex={0}
              className="toast glass glass--pill glass--strong"
              onClick={() => dismissToast(t.id)}
              initial={{ opacity: 0, y: 24, scale: 0.9, filter: 'blur(6px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
              exit={{ opacity: 0, scale: 0.9, filter: 'blur(6px)' }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            >
              <Icon size={16} />
              {t.message}
              {t.action && (
                <button
                  className="glass-btn toast__action"
                  onClick={(e) => {
                    e.stopPropagation()
                    dismissToast(t.id)
                    t.action!.run()
                  }}
                >
                  {t.action.label}
                </button>
              )}
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
