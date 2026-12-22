import { lazyView } from '@/core/lazyView'
import { Heart, PenLine, Users } from 'lucide-react'
import { defineModule } from '@/core/modules/types'
import { pct } from '@/core/format'
import { StatCard } from '@/ui/StatCard'
import { useSocialHome } from './home'

function Engagement() {
  const { data, loading } = useSocialHome()
  return <StatCard label="Engajamento" icon={Heart} hue={312} metric={data?.engagement} loading={loading} format={pct} emptyHint="Chega com o Social" />
}

export default defineModule({
  id: 'social',
  name: 'Social',
  tagline: 'A rede da sua equipe e comunidade',
  icon: Users,
  hue: 312,
  status: 'soon',
  order: 30,
  view: lazyView(() => import('./View')),
  widgets: [{ id: 'social.engagement', slot: 'kpi', order: 4, component: Engagement }],
  commands: [
    { id: 'post', label: 'Criar publicação', icon: PenLine, keywords: ['post', 'feed'], run: (s) => s.toast('Publicações chegam com o Social') },
  ],
})
