import { motion } from 'motion/react'
import { Workflow } from 'lucide-react'
import { EmptyState } from '@/ui/EmptyState'
import { Widget } from '@/ui/Widget'
import { useThemeHue } from '@/core/theme'
import { useProspectHome } from '../home'

const HUES = [232, 266, 312]

function Ring({ value, hue: moduleHue }: { value: number; hue: number }) {
  const hue = useThemeHue(moduleHue)
  const r = 18
  const c = 2 * Math.PI * r
  return (
    <svg width="46" height="46" viewBox="0 0 46 46" className="ring">
      <circle cx="23" cy="23" r={r} fill="none" strokeWidth="4" style={{ stroke: 'hsl(var(--ov) / 0.08)' }} />
      <motion.circle
        cx="23"
        cy="23"
        r={r}
        fill="none"
        stroke={`hsl(${hue} 90% 68%)`}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - value) }}
        transition={{ type: 'spring', stiffness: 50, damping: 14, delay: 0.5 }}
        transform="rotate(-90 23 23)"
        style={{ filter: `drop-shadow(0 0 5px hsl(${hue} 40% 70% / 0.35))` }}
      />
    </svg>
  )
}

export function Cadences() {
  const { data, loading } = useProspectHome()
  const cadences = data?.cadences ?? []
  return (
    <Widget title="Cadências" subtitle="Sequências de prospecção ativas" className="cadences" radius={30}>
      {!cadences.length ? (
        <EmptyState
          icon={Workflow}
          loading={loading}
          title={data?.cadences ? 'Nenhuma cadência ativa' : 'Sem dados ainda'}
          hint={data?.cadences ? undefined : 'As cadências aparecem aqui quando a Prospecção estiver no ar.'}
        />
      ) : (
        <ul className="cadences__list">
          {cadences.map((c, i) => (
            <motion.li key={c.id} whileHover={{ scale: 1.02 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }}>
              <Ring value={c.steps ? c.step / c.steps : 0} hue={HUES[i % HUES.length]} />
              <div>
                <b>{c.name}</b>
                <small>
                  Etapa {c.step} de {c.steps}
                </small>
              </div>
              <span className="cadences__reply">
                <b>{Math.round(c.replyRate)}%</b>
                <small>respostas</small>
              </span>
            </motion.li>
          ))}
        </ul>
      )}
    </Widget>
  )
}
