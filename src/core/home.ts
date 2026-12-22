import { useEffect, useSyncExternalStore } from 'react'
import { api } from './api'
import { useSession } from './auth'
import type { Range } from './shell'

/**
 * Real numbers for the home screen, from `GET /api/home?range=…`.
 *
 * The API answers one entry per module the user may open. A module that has
 * not been built yet (or has no data) answers `null`, and its widgets show
 * "Sem dados ainda" — nothing on the home screen is invented. When a module
 * lands in the backend it fills its entry, and the widgets light up.
 */
type Status = 'loading' | 'ready' | 'error'

interface HomeState {
  status: Status
  range: Range
  modules: Record<string, unknown>
}

let state: HomeState = { status: 'loading', range: 'week', modules: {} }
const listeners = new Set<() => void>()
let inflight: { key: string; at: number } | null = null

function set(next: HomeState) {
  state = next
  listeners.forEach((l) => l())
}

/** `who` changes with the user and their modules, so nobody sees another's numbers. */
async function load(range: Range, who: string) {
  const key = `${who}|${range}`
  // One request per key at a time; re-fetch at most every 15s on remounts.
  if (inflight && inflight.key === key && Date.now() - inflight.at < 15_000) return
  const fresh = inflight?.key !== key
  inflight = { key, at: Date.now() }
  if (fresh) set({ status: 'loading', range, modules: {} })
  try {
    const res = await api<{ modules: Record<string, unknown> }>(`/home?range=${range}`)
    if (inflight?.key === key) set({ status: 'ready', range, modules: res.modules ?? {} })
  } catch {
    if (inflight?.key === key) {
      set({ ...state, status: 'error' })
      inflight = null
    }
  }
}

/** Fetches the home data for the range; call once from the home screen. */
export function useHomeLoader(range: Range) {
  const session = useSession()
  const who = session ? `${session.id}:${session.role}:${session.modules.join(',')}` : ''
  const dev = !!session?.dev
  useEffect(() => {
    // The local dev user has no backend: every module simply has no data yet.
    if (dev) set({ status: 'ready', range, modules: {} })
    else if (who) void load(range, who)
  }, [range, who, dev])
}

function useHomeState() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/**
 * One module's home entry. `data` is null both while loading and when the
 * module has nothing yet — check `loading` to tell them apart.
 */
export function useModuleHome<T>(moduleId: string): { loading: boolean; data: T | null } {
  const s = useHomeState()
  const data = (s.modules[moduleId] ?? null) as T | null
  return { loading: s.status === 'loading', data }
}

/** Every module's entry, for widgets that merge across modules (activity feed). */
export function useAllHome() {
  return useHomeState()
}
