import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type MotionValue } from 'motion/react'
import { House, UserCog, type LucideIcon } from 'lucide-react'
import { canViewTeam, useSession } from '@/core/auth'
import { useAllHome } from '@/core/home'
import { useAvailableModules } from '@/core/modules/access'
import type { ModuleHome } from '@/core/modules/types'
import { useRoute } from '@/core/router'
import { useShell } from '@/core/shell'
import { useRefraction } from '@/core/glass/refraction'
import { useProximity } from '@/core/motion/proximity'

function useIsCompact() {
  const query = '(max-width: 760px)'
  const [compact, setCompact] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const fn = () => setCompact(mq.matches)
    mq.addEventListener('change', fn)
    return () => mq.removeEventListener('change', fn)
  }, [])
  return compact
}

/**
 * macOS-style magnifying dock. Lists Home + the modules this user may open
 * (company plan × role, from the API), so new extensions appear here
 * automatically. Vertical rail on desktop, bottom bar on phones.
 */
export function Dock() {
  const modules = useAvailableModules()
  const session = useSession()
  const home = useAllHome()
  const route = useRoute()
  const { navigate } = useShell()
  const compact = useIsCompact()
  const axis = useMotionValue(Infinity)
  const ref = useProximity<HTMLElement>({ radius: 200 })
  useRefraction(ref, { radius: 999, bezel: 18, strength: 34, aberration: 1.2, blur: 5 })

  const items: { id: string; label: string; icon: LucideIcon; hue: number; badge?: number; soon?: boolean }[] = [
    { id: 'home', label: 'Início', icon: House, hue: 266 },
    ...modules.map((m) => ({
      id: m.id,
      label: m.name,
      icon: m.icon,
      hue: m.hue,
      badge: (home.modules[m.id] as ModuleHome | null)?.badge,
      soon: m.status === 'soon',
    })),
  ]

  return (
    <motion.nav
      ref={ref}
      className={`dock glass glass--pill glass--strong ${compact ? 'dock--h' : 'dock--v'}`}
      aria-label="Módulos"
      initial={compact ? { y: 60, opacity: 0 } : { x: -60, opacity: 0 }}
      animate={{ x: 0, y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 150, damping: 20, delay: 0.25 }}
      onPointerMove={(e) => axis.set(compact ? e.clientX : e.clientY)}
      onPointerLeave={() => axis.set(Infinity)}
    >
      {items.map((it, i) => (
        <DockItem
          key={it.id}
          {...it}
          index={i}
          axis={axis}
          compact={compact}
          active={route === it.id}
          onClick={() => navigate(it.id)}
        />
      ))}
      <span className="dock__sep" />
      {canViewTeam(session) && (
        <DockItem
          id="equipe"
          label="Equipe"
          icon={UserCog}
          hue={266}
          index={items.length}
          axis={axis}
          compact={compact}
          active={route === 'equipe'}
          onClick={() => navigate('equipe')}
        />
      )}
    </motion.nav>
  )
}

function DockItem({
  label,
  icon: Icon,
  hue,
  badge,
  soon,
  axis,
  compact,
  active,
  ghost,
  index,
  onClick,
}: {
  id: string
  label: string
  icon: LucideIcon
  hue: number
  badge?: number
  soon?: boolean
  axis: MotionValue<number>
  compact: boolean
  active: boolean
  ghost?: boolean
  index: number
  onClick: () => void
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const [hover, setHover] = useState(false)
  const base = compact ? 44 : 46
  const peak = compact ? 58 : 72

  const distance = useTransform(axis, (v) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r || !Number.isFinite(v)) return Infinity
    return v - (compact ? r.left + r.width / 2 : r.top + r.height / 2)
  })
  const sizeRaw = useTransform(distance, [-150, 0, 150], [base, peak, base], { clamp: true })
  const size = useSpring(sizeRaw, { stiffness: 380, damping: 26, mass: 0.2 })
  const iconSize = useTransform(size, (s) => s * 0.42)

  return (
    <motion.button
      ref={ref}
      className={`dock__item ${active ? 'is-active' : ''} ${ghost ? 'dock__item--ghost' : ''}`}
      style={{ width: size, height: size, ['--h' as string]: hue }}
      onClick={onClick}
      onHoverStart={() => setHover(true)}
      onHoverEnd={() => setHover(false)}
      whileTap={{ scale: 0.86 }}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      initial={{ opacity: 0, scale: 0.4 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 18, delay: 0.35 + index * 0.06 }}
    >
      <motion.span className="dock__icon" style={{ width: iconSize, height: iconSize }}>
        <Icon width="100%" height="100%" strokeWidth={1.9} />
      </motion.span>
      {!!badge && <span className="dock__badge">{badge > 99 ? '99+' : badge}</span>}
      {soon && <span className="dock__soon" />}
      {active && (
        <motion.span
          layoutId="dock-active"
          className="dock__indicator"
          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
        />
      )}
      <AnimatePresence>
        {hover && (
          <motion.span
            className="dock__tip"
            initial={compact ? { opacity: 0, y: 6, x: '-50%' } : { opacity: 0, x: -6, y: '-50%' }}
            animate={compact ? { opacity: 1, y: 0, x: '-50%' } : { opacity: 1, x: 0, y: '-50%' }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            {label}
            {soon && <em> · em breve</em>}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  )
}
