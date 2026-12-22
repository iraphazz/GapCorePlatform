import { motion } from 'motion/react'
import { ArrowUpRight } from 'lucide-react'
import { useModuleHome } from '@/core/home'
import { useAvailableModules } from '@/core/modules/access'
import { useShell } from '@/core/shell'
import type { GapModule, ModuleHome } from '@/core/modules/types'
import { Glass } from '@/ui/Glass'

const STATUS: Record<GapModule['status'], string> = {
  active: 'Ativo',
  beta: 'Beta',
  soon: 'Em breve',
}

/** Card numbers come from the module's `/api/home` entry; none yet → said so. */
function Highlights({ id }: { id: string }) {
  const { data, loading } = useModuleHome<ModuleHome>(id)
  const highlights = data?.highlights
  if (!highlights?.length) {
    return <p className="mod-card__nodata">{loading ? 'Carregando…' : 'Sem dados ainda'}</p>
  }
  return (
    <dl className="mod-card__stats">
      {highlights.map((h) => (
        <div key={h.label}>
          <dt>{h.label}</dt>
          <dd>
            {h.value}
            {h.trend !== undefined && (
              <small className={h.trend >= 0 ? 'up' : 'down'}>
                {h.trend >= 0 ? '+' : ''}
                {h.trend}%
              </small>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Grid of the modules this user may open — the heart of the modular home screen. */
export function ModuleLauncher() {
  const modules = useAvailableModules()
  const { navigate } = useShell()

  return (
    <section className="launcher">
      <header className="section-head">
        <div>
          <h2>Seus módulos</h2>
          <p>
            {modules.length === 0
              ? 'Nenhum módulo liberado para você ainda — fale com o administrador'
              : `${modules.length} ${modules.length === 1 ? 'liberado' : 'liberados'} para você`}
          </p>
        </div>
      </header>
      <div className="launcher__grid">
        {modules.map((m, i) => (
          <motion.div
            key={m.id}
            initial={{ opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 140, damping: 18, delay: 0.35 + i * 0.08 }}
          >
            <Glass
              as="article"
              className="mod-card"
              interactive
              tilt={9}
              reach={300}
              radius={30}
              hue={m.hue}
              refract={{ bezel: 26, strength: 36 }}
              style={{ ['--h' as string]: m.hue }}
              onClick={() => navigate(m.id)}
              tabIndex={0}
              role="button"
              aria-label={`Abrir ${m.name}`}
              onKeyDown={(e) => e.key === 'Enter' && navigate(m.id)}
            >
              <div className="mod-card__top">
                <span className="mod-card__icon">
                  <m.icon size={24} strokeWidth={1.9} />
                </span>
                <span className={`chip ${m.status === 'active' ? 'chip--brand' : ''}`}>
                  {m.status === 'active' && <span className="pulse-dot" />}
                  {STATUS[m.status]}
                </span>
              </div>
              <h3 className="mod-card__name">{m.name}</h3>
              <p className="mod-card__tag">{m.tagline}</p>
              <Highlights id={m.id} />
              <footer className="mod-card__foot">
                <span>Abrir módulo</span>
                <span className="mod-card__go">
                  <ArrowUpRight size={16} />
                </span>
              </footer>
            </Glass>
          </motion.div>
        ))}

      </div>
    </section>
  )
}
