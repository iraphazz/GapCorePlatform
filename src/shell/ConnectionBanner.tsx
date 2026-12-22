import { AnimatePresence, motion } from 'motion/react'
import { DatabaseZap, RefreshCw, WifiOff } from 'lucide-react'
import { probe, useConnection } from '@/core/connection'

/** Shown over everything while the API (or its database) is unreachable. */
export function ConnectionBanner() {
  const state = useConnection()
  return (
    <AnimatePresence>
      {state !== 'up' && (
        <motion.div
          className="conn glass glass--pill glass--strong"
          role="alert"
          initial={{ opacity: 0, y: -24, x: '-50%', filter: 'blur(6px)' }}
          animate={{ opacity: 1, y: 0, x: '-50%', filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
          exit={{ opacity: 0, y: -24, x: '-50%' }}
          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        >
          <span className="conn__icon">{state === 'down' ? <WifiOff size={16} /> : <DatabaseZap size={16} />}</span>
          <span className="conn__text">
            <b>{state === 'down' ? 'Sem conexão com o servidor' : 'O servidor está com instabilidade'}</b>
            <small>Seus dados estão seguros. Tentando reconectar automaticamente…</small>
          </span>
          <button className="glass-btn conn__retry" onClick={() => void probe()}>
            <RefreshCw size={14} /> Tentar agora
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
