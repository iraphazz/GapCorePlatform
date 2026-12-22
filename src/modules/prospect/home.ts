import { useModuleHome } from '@/core/home'
import type { Metric, ModuleHome } from '@/core/modules/types'

/** Prospecção's entry in `GET /api/home` (null until its backend exists). */
export interface ProspectHome extends ModuleHome {
  leads?: Metric
  cadences?: { id: string; name: string; step: number; steps: number; replyRate: number }[]
}

export const useProspectHome = () => useModuleHome<ProspectHome>('prospect')
