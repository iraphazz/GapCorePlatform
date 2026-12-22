import { motion } from 'motion/react'
import { useSession } from '@/core/auth'
import { useHomeLoader } from '@/core/home'
import { useAvailableModules } from '@/core/modules/access'
import type { ModuleWidget } from '@/core/modules/types'
import { useShell, type Range } from '@/core/shell'
import { Segmented } from '@/ui/Segmented'
import { LiveActivity } from './LiveActivity'
import { ModuleLauncher } from './ModuleLauncher'

function greeting(d = new Date()) {
  const h = d.getHours()
  if (h < 5) return 'Boa madrugada'
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

const RANGES: { value: Range; label: string }[] = [
  { value: 'day', label: 'Hoje' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mês' },
]

const rise = (i: number) => ({
  initial: { opacity: 0, y: 24, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } },
  transition: { type: 'spring' as const, stiffness: 120, damping: 20, delay: 0.15 + i * 0.07 },
})

/**
 * Home screen. It owns no business widgets itself: KPIs, main and side panels
 * are collected from the `widgets` of each module the user may open, and their
 * numbers come from `/api/home` (see core/home.ts).
 */
export function HomeView() {
  const modules = useAvailableModules()
  const { range, setRange } = useShell()
  const session = useSession()
  useHomeLoader(range)
  const firstName = session?.name.split(' ')[0] ?? ''

  const widgets = modules
    .flatMap((m) => m.widgets ?? [])
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
  const bySlot = (slot: ModuleWidget['slot']) => widgets.filter((w) => w.slot === slot)

  const date = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const today = date.charAt(0).toUpperCase() + date.slice(1)

  return (
    <div className="home">
      <header className="home__hero">
        <motion.div {...rise(0)}>
          <p className="home__date">{today}</p>
          <h1 className="home__title">
            {greeting()}, <em>{firstName}</em>
          </h1>
        </motion.div>
        <motion.div className="home__controls" {...rise(1)}>
          <Segmented value={range} options={RANGES} onChange={setRange} />
        </motion.div>
      </header>

      <div className="home__kpis">
        {bySlot('kpi').map((w, i) => (
          <motion.div key={w.id} {...rise(2 + i)}>
            <w.component />
          </motion.div>
        ))}
      </div>

      <div className="home__grid">
        <div className="home__main">
          <ModuleLauncher />
          <div className="home__widgets">
            {bySlot('main').map((w, i) => (
              <motion.div key={w.id} className={`span-${w.size ?? 'md'}`} {...rise(6 + i)}>
                <w.component />
              </motion.div>
            ))}
          </div>
        </div>
        <aside className="home__side">
          {bySlot('side').map((w, i) => (
            <motion.div key={w.id} {...rise(5 + i)}>
              <w.component />
            </motion.div>
          ))}
          <motion.div {...rise(7)}>
            <LiveActivity />
          </motion.div>
        </aside>
      </div>
    </div>
  )
}
