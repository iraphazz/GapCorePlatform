import { motion } from 'motion/react'
import { ArrowLeft } from 'lucide-react'
import { getModule } from '@/core/modules/registry'
import { useShell } from '@/core/shell'
import { Glass } from './Glass'

/** Temporary full-screen view for modules that are still being built. */
export function ModulePlaceholder({ id, note }: { id: string; note?: string }) {
  const mod = getModule(id)
  const { navigate } = useShell()
  if (!mod) return null
  const Icon = mod.icon

  return (
    <div className="placeholder" style={{ ['--h' as string]: mod.hue }}>
      <Glass className="placeholder__card" radius={40} tilt={4} reach={500} hue={mod.hue} refract={{ bezel: 34, strength: 48 }}>
        <div className="placeholder__orbits" aria-hidden>
          <span />
          <span />
          <span />
        </div>
        <motion.span
          className="placeholder__icon"
          initial={{ scale: 0.4, rotate: -30, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 180, damping: 12, delay: 0.15 }}
        >
          <Icon size={38} strokeWidth={1.7} />
        </motion.span>
        <h1>{mod.name}</h1>
        <p>{mod.tagline}</p>
        <span className="chip chip--brand">
          <span className="pulse-dot" /> {note ?? 'Em construção'}
        </span>
        <button className="glass-btn" onClick={() => navigate('home')}>
          <ArrowLeft size={15} /> Voltar ao início
        </button>
      </Glass>
    </div>
  )
}
