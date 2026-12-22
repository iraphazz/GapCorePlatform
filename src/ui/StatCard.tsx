import { motion } from 'motion/react'
import { TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react'
import type { Metric } from '@/core/modules/types'
import { CountUp } from './CountUp'
import { Glass } from './Glass'
import { Sparkline } from './Sparkline'

export interface StatCardProps {
  label: string
  icon: LucideIcon
  hue: number
  /** From the module's `/api/home` entry; null/undefined → "Sem dados ainda". */
  metric?: Metric | null
  loading?: boolean
  format?: (n: number) => string
  /** Shown under "Sem dados ainda", e.g. where the numbers will come from. */
  emptyHint?: string
}

/** KPI tile: icon, counting number, trend chip and interactive sparkline. */
export function StatCard({ label, icon: Icon, hue, metric, loading, format, emptyHint }: StatCardProps) {
  const data = metric?.series ?? []
  const hasData = !!metric && data.length > 0
  const first = data[0]
  const last = data[data.length - 1]
  const trend = metric?.trend ?? (hasData ? ((last - first) / (first || 1)) * 100 : 0)
  const up = trend >= 0

  return (
    <Glass className={`stat ${hasData ? '' : 'stat--empty'}`} tilt={6} reach={220} hue={hue} radius={26}>
      <div className="stat__top">
        <motion.span
          className="stat__icon"
          style={{ ['--h' as string]: hue }}
          whileHover={{ rotate: -8, scale: 1.08 }}
          transition={{ type: 'spring', stiffness: 400, damping: 14 }}
        >
          <Icon size={17} strokeWidth={2.2} />
        </motion.span>
        <span className="stat__label">{label}</span>
        {hasData && (
          <span className={`chip ${up ? 'chip--up' : 'chip--down'}`}>
            {up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {Math.abs(trend).toFixed(1)}%
          </span>
        )}
      </div>
      {hasData ? (
        <>
          <div className="stat__value">
            <CountUp value={metric.value} format={format} />
          </div>
          <Sparkline data={data} hue={hue} height={46} format={format} />
        </>
      ) : (
        <>
          <div className="stat__value stat__value--empty" aria-hidden>
            —
          </div>
          <div className="stat__empty">
            <span className="stat__flat" aria-hidden />
            <small>{loading ? 'Carregando…' : 'Sem dados ainda'}</small>
            {!loading && emptyHint && <small className="stat__hint">{emptyHint}</small>}
          </div>
        </>
      )}
    </Glass>
  )
}
