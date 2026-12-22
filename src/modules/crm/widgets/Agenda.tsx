import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { CalendarDays, Phone, Plus, Users, Video, type LucideIcon } from 'lucide-react'
import { useShell } from '@/core/shell'
import { EmptyState } from '@/ui/EmptyState'
import { Widget } from '@/ui/Widget'
import { useCrmHome } from '../home'

const KIND: Record<string, { icon: LucideIcon; hue: number }> = {
  meeting: { icon: Users, hue: 266 },
  video: { icon: Video, hue: 232 },
  call: { icon: Phone, hue: 312 },
}

interface Slot {
  id: string
  at: number // minutes from midnight
  dur: number
  title: string
  who: string
  icon: LucideIcon
  hue: number
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

export function Agenda() {
  const { navigate } = useShell()
  const { data, loading } = useCrmHome()
  const [now, setNow] = useState(() => {
    const d = new Date()
    return d.getHours() * 60 + d.getMinutes()
  })

  useEffect(() => {
    const id = window.setInterval(() => {
      const d = new Date()
      setNow(d.getHours() * 60 + d.getMinutes())
    }, 30_000)
    return () => window.clearInterval(id)
  }, [])

  const slots: Slot[] = (data?.agenda ?? []).map((a) => {
    const d = new Date(a.at)
    const k = KIND[a.kind] ?? KIND.meeting
    return { id: a.id, at: d.getHours() * 60 + d.getMinutes(), dur: a.durationMin, title: a.title, who: a.who, ...k }
  })
  const nextIdx = slots.findIndex((s) => s.at + s.dur > now)

  return (
    <Widget
      title="Hoje"
      subtitle={new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' })}
      action={
        <button className="glass-btn glass-btn--icon" aria-label="Ver e criar tarefas" onClick={() => navigate('crm/tasks')}>
          <Plus size={16} />
        </button>
      }
      className="agenda"
      radius={28}
    >
      {!slots.length && (
        <EmptyState
          icon={CalendarDays}
          loading={loading}
          title={data?.agenda ? 'Nenhum compromisso hoje' : 'Sem dados ainda'}
          hint={data?.agenda ? undefined : 'Seus compromissos aparecem aqui quando o CRM estiver no ar.'}
          compact
        />
      )}
      <ol className="agenda__list">
        {slots.map((s, i) => {
          const state = s.at + s.dur <= now ? 'past' : s.at <= now ? 'live' : i === nextIdx ? 'next' : 'later'
          const Icon = s.icon
          return (
            <motion.li
              key={s.id}
              className={`agenda__item is-${state}`}
              style={{ ['--h' as string]: s.hue }}
              whileHover={{ x: 4 }}
              transition={{ type: 'spring', stiffness: 400, damping: 24 }}
            >
              <time>{hhmm(s.at)}</time>
              <span className="agenda__rail">
                <i />
              </span>
              <div className="agenda__card">
                <span className="agenda__icon">
                  <Icon size={14} />
                </span>
                <div>
                  <b>{s.title}</b>
                  <small>
                    {s.who} · {s.dur} min
                  </small>
                </div>
                {state === 'live' && <span className="chip chip--brand">Agora</span>}
                {state === 'next' && <span className="chip">Em {Math.max(1, s.at - now)} min</span>}
              </div>
            </motion.li>
          )
        })}
      </ol>
    </Widget>
  )
}
