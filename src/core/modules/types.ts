import type { ComponentType } from 'react'
import type { LucideIcon } from 'lucide-react'

export type ModuleStatus = 'active' | 'beta' | 'soon'

/** Where a widget is placed on the home screen. */
export type WidgetSlot = 'kpi' | 'main' | 'side'

/** Column span on the 12-col home grid (kpi slot ignores it). */
export type WidgetSize = 'sm' | 'md' | 'lg' | 'full'

export interface ModuleWidget {
  id: string
  slot: WidgetSlot
  size?: WidgetSize
  order?: number
  component: ComponentType
}

export interface ShellApi {
  navigate: (moduleId: string) => void
  /** `action` adds a button (e.g. "Desfazer") and keeps the toast up longer. */
  toast: (
    message: string,
    opts?: { icon?: LucideIcon; tone?: 'info' | 'success'; action?: { label: string; run: () => void } },
  ) => void
  openPalette: () => void
}

export interface ModuleCommand {
  id: string
  label: string
  hint?: string
  icon?: LucideIcon
  keywords?: string[]
  run: (shell: ShellApi) => void
}

export interface ModuleHighlight {
  label: string
  value: string
  trend?: number
}

/** A KPI series as the API sends it: the points and the headline number. */
export interface Metric {
  series: number[]
  value: number
  /** % change over the period; derived from the series when absent. */
  trend?: number
}

export interface ActivityEvent {
  id: string
  who: string
  what: string
  target: string
  /** ISO timestamp. */
  at: string
}

/**
 * What every module may send in its `/api/home` entry, next to its own
 * widget data. Absent (or the whole entry `null`) means "no data yet".
 */
export interface ModuleHome {
  /** Two headline numbers on the module card. */
  highlights?: ModuleHighlight[]
  /** Pending count on the dock icon. */
  badge?: number
  /** Recent events for the cross-module activity feed. */
  activity?: ActivityEvent[]
}

/**
 * The contract every GapCore extension implements.
 * Drop a folder in `src/modules/<id>/` with a `manifest.ts(x)` that default-exports
 * `defineModule({...})` and the shell picks it up automatically — dock, launcher,
 * command palette, home widgets and routing.
 */
export interface GapModule {
  id: string
  name: string
  tagline: string
  icon: LucideIcon
  /** Hue (0–360) that tints the module inside the purple system. */
  hue: number
  status: ModuleStatus
  order: number
  /** Full-screen view. Use `lazy(() => import('./View'))` to keep it out of the main bundle. */
  view?: ComponentType
  widgets?: ModuleWidget[]
  commands?: ModuleCommand[]
  // Numbers (card highlights, dock badge) come from the API — see ModuleHome.
}

export const defineModule = (m: GapModule) => m
