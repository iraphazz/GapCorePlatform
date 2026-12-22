import { lazyView } from '@/core/lazyView'
import { Megaphone, Upload, UserSearch } from 'lucide-react'
import { defineModule } from '@/core/modules/types'
import { int } from '@/core/format'
import { StatCard } from '@/ui/StatCard'
import { useProspectHome } from './home'
import { Cadences } from './widgets/Cadences'

function Leads() {
  const { data, loading } = useProspectHome()
  return <StatCard label="Leads novos" icon={UserSearch} hue={232} metric={data?.leads} loading={loading} format={int} emptyHint="Chega com o Marketing" />
}

export default defineModule({
  id: 'prospect',
  name: 'Marketing',
  tagline: 'Campanhas, anúncios e canais para atrair clientes',
  icon: Megaphone,
  hue: 232,
  status: 'soon',
  order: 20,
  view: lazyView(() => import('./View')),
  widgets: [
    { id: 'prospect.leads', slot: 'kpi', order: 2, component: Leads },
    { id: 'prospect.cadences', slot: 'main', size: 'sm', order: 2, component: Cadences },
  ],
  commands: [
    { id: 'import', label: 'Importar lista de leads', icon: Upload, keywords: ['csv', 'linkedin'], run: (s) => s.toast('Importação chega com o Marketing') },
  ],
})
