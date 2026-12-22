import { useModuleHome } from '@/core/home'
import type { Metric, ModuleHome } from '@/core/modules/types'

/** Social's entry in `GET /api/home` (null until its backend exists). */
export interface SocialHome extends ModuleHome {
  /** Interactions per member, %. */
  engagement?: Metric
}

export const useSocialHome = () => useModuleHome<SocialHome>('social')
