import { useMemo } from 'react'
import { useSession, type Session } from '@/core/auth'
import { getModule, useModules } from './registry'

/**
 * The modules the signed-in user may open: built into the app *and* enabled
 * for their company *and* allowed for their role (the backend decides the last
 * two, in `/api/auth/me`). Dock, launcher, palette, home widgets and routing
 * all read this list, so a module the user can't use simply isn't there.
 */
export function useAvailableModules() {
  const modules = useModules()
  const session = useSession()
  return useMemo(() => modules.filter((m) => allowed(session, m.id)), [modules, session])
}

/** The module for a route, only if the user may open it. */
export function useAvailableModule(id: string) {
  const session = useSession()
  useModules()
  return allowed(session, id) ? getModule(id) : undefined
}

/** The local dev user (`npm run dev` without a backend) opens every module. */
const allowed = (session: Session | null | undefined, id: string) => !!session && (session.dev || session.modules.includes(id))
