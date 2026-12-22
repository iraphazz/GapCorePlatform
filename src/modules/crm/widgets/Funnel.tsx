import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowUpRight, Filter } from 'lucide-react'
import { useShell } from '@/core/shell'
import { brl } from '@/core/format'
import { EmptyState } from '@/ui/EmptyState'
import { Widget } from '@/ui/Widget'
import { useCrmHome, type CrmHome } from '../home'

/** Sales funnel as glass bars. Bars swell towards the pointer and reveal their values. */
export function Funnel() {
  const { navigate } = useShell()
  const { data, loading } = useCrmHome()
  const stages = data?.funnel

  const open = (
    <button className="glass-btn" onClick={() => navigate('crm')}>
      Ver CRM <ArrowUpRight size={14} />
    </button>
  )

  if (!stages?.length || !stages[0].count) {
    return (
      <Widget title="Funil de vendas" subtitle="Etapas dos negócios no período" action={open} className="funnel" radius={30}>
        <EmptyState
          icon={Filter}
          loading={loading}
          hint="O funil aparece quando houver negociações criadas no período."
        />
      </Widget>
    )
  }
  return <FunnelBars stages={stages} action={open} />
}

function FunnelBars({ stages: data, action }: { stages: NonNullable<CrmHome['funnel']>; action: React.ReactNode }) {
  const [hover, setHover] = useState<number | null>(null)
  const wrap = useRef<HTMLDivElement>(null)

  // Pointer proximity is written straight to CSS vars — no React render per move.
  const setNear = (x: number | null) => {
    const cols = wrap.current?.children
    if (!cols) return
    for (let i = 0; i < cols.length; i++) {
      const near = x === null ? 0 : Math.max(0, 1 - Math.abs(x - (i + 0.5) / cols.length) * 3.2)
      ;(cols[i] as HTMLElement).style.setProperty('--near', near.toFixed(2))
    }
  }

  const max = data[0].count
  const won = data[data.length - 1]
  const best = data.reduce((b, d, i) => (i && data[i - 1].count && d.count / data[i - 1].count > b.rate ? { i, rate: d.count / data[i - 1].count } : b), { i: 1, rate: 0 }).i

  return (
    <Widget
      title="Funil de vendas"
      subtitle={`Taxa de ganho ${((won.count / data[0].count) * 100).toFixed(1)}% · ${brl(won.value)} fechados`}
      action={action}
      className="funnel"
      radius={30}
    >
      <div
        ref={wrap}
        className="funnel__bars"
        onPointerMove={(e) => {
          const r = wrap.current!.getBoundingClientRect()
          setNear((e.clientX - r.left) / r.width)
        }}
        onPointerLeave={() => {
          setNear(null)
          setHover(null)
        }}
      >
        {data.map((d, i) => {
          const h = Math.max(8, (d.count / max) * 100)
          const isBest = i === best
          return (
            <div
              key={d.stage}
              className={`funnel__col ${hover === i ? 'is-hover' : ''} ${isBest ? 'is-best' : ''}`}
              onPointerEnter={() => setHover(i)}
            >
              <motion.span
                className="funnel__value"
                animate={{ opacity: hover === i || isBest ? 1 : 0.55, y: hover === i ? -4 : 0 }}
              >
                {d.count.toLocaleString('pt-BR')}
              </motion.span>
              <div className="funnel__track">
                <motion.div
                  className="funnel__bar"
                  initial={{ height: '0%' }}
                  animate={{ height: `${h}%` }}
                  transition={{ type: 'spring', stiffness: 120, damping: 16, delay: hover === null ? i * 0.06 : 0 }}
                >
                  {hover === i && (
                    <motion.div
                      className="funnel__tip glass glass--strong"
                      initial={{ opacity: 0, y: 6, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                    >
                      <b>{brl(d.value)}</b>
                      {i > 0 && data[i - 1].count > 0 && <span>{((d.count / data[i - 1].count) * 100).toFixed(0)}% da etapa anterior</span>}
                    </motion.div>
                  )}
                </motion.div>
              </div>
              <span className="funnel__label">{d.stage}</span>
            </div>
          )
        })}
      </div>
    </Widget>
  )
}
