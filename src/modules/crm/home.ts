import { useModuleHome } from '@/core/home'
import type { Metric, ModuleHome } from '@/core/modules/types'

/** The CRM's entry in `GET /api/home` (null until the CRM backend exists). */
export interface CrmHome extends ModuleHome {
  /** Open pipeline value, BRL. */
  pipeline?: Metric
  /** Won / closed deals, %. */
  conversion?: Metric
  funnel?: { stage: string; count: number; value: number }[]
  /** Today's appointments. */
  agenda?: { id: string; at: string; durationMin: number; title: string; who: string; kind: 'meeting' | 'video' | 'call' }[]
  /** "Minha meta" (sellers) or "Meta da equipe" (managers); null when none is set. */
  goal?: { team: boolean; metric: 'revenue' | 'deals'; month: string; cell: { target: number; achieved: number; projected: number; percent: number; projectedPercent: number } } | null
}

export const useCrmHome = () => useModuleHome<CrmHome>('crm')
