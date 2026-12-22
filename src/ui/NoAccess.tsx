import { ArrowLeft, Lock } from 'lucide-react'
import { useShell } from '@/core/shell'
import { Glass } from './Glass'

/** Full-screen view for a route the user's company or role does not include. */
export function NoAccess({ what = 'este módulo' }: { what?: string }) {
  const { navigate } = useShell()
  return (
    <div className="placeholder" style={{ ['--h' as string]: 266 }}>
      <Glass className="placeholder__card" radius={40} hue={266}>
        <span className="placeholder__icon">
          <Lock size={34} strokeWidth={1.7} />
        </span>
        <h1>Sem acesso</h1>
        <p>Você não tem acesso a {what}. Se precisar, peça ao administrador da sua empresa.</p>
        <button className="glass-btn" onClick={() => navigate('home')}>
          <ArrowLeft size={15} /> Voltar ao início
        </button>
      </Glass>
    </div>
  )
}
