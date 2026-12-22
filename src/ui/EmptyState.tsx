import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'

/**
 * What a widget shows while its module has no data: an honest "nothing yet"
 * instead of placeholder numbers.
 */
export function EmptyState({
  icon: Icon,
  title = 'Sem dados ainda',
  hint,
  action,
  loading,
  compact,
}: {
  icon: LucideIcon
  title?: string
  hint?: ReactNode
  action?: ReactNode
  loading?: boolean
  compact?: boolean
}) {
  return (
    <motion.div
      className={`empty ${compact ? 'empty--compact' : ''} ${loading ? 'is-loading' : ''}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      role="status"
    >
      <span className="empty__icon" aria-hidden>
        <Icon size={compact ? 16 : 20} strokeWidth={1.9} />
      </span>
      <div className="empty__text">
        <b>{loading ? 'Carregando…' : title}</b>
        {hint && !loading && <small>{hint}</small>}
      </div>
      {action && !loading && <div className="empty__action">{action}</div>}
    </motion.div>
  )
}
