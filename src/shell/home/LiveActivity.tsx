import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Activity } from 'lucide-react'
import { useAllHome } from '@/core/home'
import { useAvailableModules } from '@/core/modules/access'
import type { ModuleHome } from '@/core/modules/types'
import { initialsOf } from '@/core/auth'
import { ago } from '@/core/format'
import { EmptyState } from '@/ui/EmptyState'
import { Widget } from '@/ui/Widget'

/** Cross-module feed: the latest `activity` every module sends in `/api/home`. */
export function LiveActivity() {
  const modules = useAvailableModules()
  const home = useAllHome()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(clock)
  }, [])

  const events = modules
    .flatMap((m) => ((home.modules[m.id] as ModuleHome | null)?.activity ?? []).map((ev) => ({ ...ev, module: m })))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 5)

  return (
    <Widget title="Atividade" subtitle="Tudo o que acontece nos seus módulos" className="activity" radius={28}>
      {!events.length ? (
        <EmptyState
          icon={Activity}
          loading={home.status === 'loading'}
          title="Nenhuma atividade ainda"
          hint="Negócios, leads e publicações da equipe aparecem aqui."
          compact
        />
      ) : (
        <ul className="activity__list">
          <AnimatePresence initial={false}>
            {events.map((ev) => (
              <motion.li
                key={`${ev.module.id}:${ev.id}`}
                layout
                initial={{ opacity: 0, x: -24, scale: 0.96, filter: 'blur(4px)' }}
                animate={{ opacity: 1, x: 0, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
                exit={{ opacity: 0, x: 24, filter: 'blur(4px)' }}
                transition={{ type: 'spring', stiffness: 260, damping: 26 }}
                className="activity__item"
                style={{ ['--h' as string]: ev.module.hue }}
              >
                <span className="activity__avatar">{initialsOf(ev.who)}</span>
                <p>
                  <b>{ev.who}</b> {ev.what} <b>{ev.target}</b>
                  <span className="activity__meta">
                    <i />
                    {ev.module.name} · {ago(ev.at, now)}
                  </span>
                </p>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </Widget>
  )
}
