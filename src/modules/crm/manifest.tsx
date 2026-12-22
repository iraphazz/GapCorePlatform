import { lazyView } from '@/core/lazyView'
import { BadgeDollarSign, Briefcase, Handshake, Percent, UserPlus } from 'lucide-react'
import { defineModule } from '@/core/modules/types'
import { brl, pct } from '@/core/format'
import { StatCard } from '@/ui/StatCard'
import { useCrmHome } from './home'
import { Agenda } from './widgets/Agenda'
import { Funnel } from './widgets/Funnel'
import { GoalWidget } from './Goals'

function Pipeline() {
  const { data, loading } = useCrmHome()
  return (
    <StatCard label="Pipeline aberto" icon={BadgeDollarSign} hue={266} metric={data?.pipeline} loading={loading} format={brl} emptyHint="Crie sua primeira negociação no CRM" />
  )
}

function Conversion() {
  const { data, loading } = useCrmHome()
  return <StatCard label="Conversão" icon={Percent} hue={286} metric={data?.conversion} loading={loading} format={pct} emptyHint="Crie sua primeira negociação no CRM" />
}

export default defineModule({
  id: 'crm',
  name: 'CRM',
  tagline: 'Negociações, contatos, empresas e funil de vendas',
  icon: Handshake,
  hue: 266,
  status: 'active',
  order: 10,
  view: lazyView(() => import('./View')),
  widgets: [
    { id: 'crm.pipeline', slot: 'kpi', order: 1, component: Pipeline },
    { id: 'crm.conversion', slot: 'kpi', order: 3, component: Conversion },
    { id: 'crm.funnel', slot: 'main', size: 'lg', order: 1, component: Funnel },
    { id: 'crm.agenda', slot: 'side', order: 1, component: Agenda },
    { id: 'crm.goal', slot: 'side', order: 0, component: GoalWidget },
  ],
  commands: [
    { id: 'new-deal', label: 'Nova negociação', icon: Briefcase, keywords: ['venda', 'negócio', 'oportunidade', 'deal', 'cliente'], run: (s) => s.navigate('crm/nova') },
    { id: 'contacts', label: 'Ver contatos', icon: UserPlus, keywords: ['pessoa', 'cliente', 'telefone'], run: (s) => s.navigate('crm') },
  ],
})
