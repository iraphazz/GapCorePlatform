import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Search, UserCog } from 'lucide-react'
import { canViewTeam, useSession } from '@/core/auth'
import { useShell } from '@/core/shell'
import { useAvailableModule } from '@/core/modules/access'
import { useRoute } from '@/core/router'
import { Glass } from '@/ui/Glass'
import { Magnetic } from '@/ui/Magnetic'
import { Logo } from './Logo'
import { Notifications } from './Notifications'
import { ProfileMenu } from './ProfileMenu'

function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

export function TopBar() {
  const { openPalette, navigate } = useShell()
  const route = useRoute()
  const session = useSession()
  const now = useClock()
  const mod = useAvailableModule(route)
  const current = route === 'equipe' ? { id: 'equipe', name: 'Equipe' } : (mod ?? null)
  const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)

  return (
    <motion.header
      className="topbar"
      initial={{ y: -40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 160, damping: 22, delay: 0.1 }}
    >
      <button className="topbar__brand" onClick={() => navigate('home')} aria-label="Início">
        <Logo />
        <span className="topbar__name">
          GapCore
          {current && (
            <motion.span
              key={current.id}
              className="topbar__crumb"
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
            >
              / {current.name}
            </motion.span>
          )}
        </span>
      </button>

      <Glass
        as="button"
        pill
        interactive
        refract={{ bezel: 14, strength: 26, aberration: 1 }}
        refractMode="always"
        className="topbar__search"
        onClick={openPalette}
        reach={320}
        type="button"
      >
        <Search size={16} />
        <span className="topbar__placeholder">Buscar contatos, negociações, empresas…</span>
        <span className="topbar__kbd">
          <span className="kbd">{isMac ? '⌘' : 'Ctrl'}</span>
          <span className="kbd">K</span>
        </span>
      </Glass>

      <div className="topbar__right">
        <span className="topbar__clock">
          {now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
        </span>
        <Notifications />
        {canViewTeam(session) && (
          <Magnetic>
            <button className="glass-btn glass-btn--icon" aria-label="Equipe e permissões" onClick={() => navigate('equipe')}>
              <UserCog size={17} />
            </button>
          </Magnetic>
        )}
        <ProfileMenu />
      </div>
    </motion.header>
  )
}
