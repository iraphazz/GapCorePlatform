import { Suspense } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { canViewTeam, useSession } from '@/core/auth'
import { lazyView } from '@/core/lazyView'
import { useAvailableModule } from '@/core/modules/access'
import { getModule } from '@/core/modules/registry'
import { useRoute } from '@/core/router'
import { ShellProvider } from '@/core/shell'
import { Background } from '@/shell/Background'
import { CommandPalette } from '@/shell/CommandPalette'
import { ConnectionBanner } from '@/shell/ConnectionBanner'
import { Dock } from '@/shell/Dock'
import { HomeView } from '@/shell/home/HomeView'
import { LoginView } from '@/shell/login/LoginView'
import { Toasts } from '@/shell/Toasts'
import { TopBar } from '@/shell/TopBar'
import { ErrorBoundary } from '@/ui/ErrorBoundary'
import { ModulePlaceholder } from '@/ui/ModulePlaceholder'
import { NoAccess } from '@/ui/NoAccess'

const TeamView = lazyView(() => import('@/shell/team/TeamView'))
const InviteView = lazyView(() => import('@/shell/invite/InviteView'))
const ResetView = lazyView(() => import('@/shell/reset/ResetView'))
const LegalView = lazyView(() => import('@/shell/legal/LegalView'))
const ProposalView = lazyView(() => import('@/shell/proposal/ProposalView'))

/** Screens that open signed in or out: they handle both themselves. */
const PUBLIC: Record<string, React.ComponentType> = {
  convite: InviteView,
  'redefinir-senha': ResetView,
  termos: LegalView,
  privacidade: LegalView,
  proposta: ProposalView,
}

// Entrance/exit blurs must end on `filter: none` (transitionEnd): any leftover
// filter makes the element a backdrop root, and glass inside it stops frosting.

function Screen({ route }: { route: string }) {
  const session = useSession()
  const mod = useAvailableModule(route)
  const View = mod?.view

  if (route === 'equipe') return canViewTeam(session) ? <TeamView /> : <NoAccess what="a equipe" />
  // A built-in module the company or role doesn't include.
  if (!mod && getModule(route)) return <NoAccess />
  if (!mod) return <HomeView />
  if (!View) return <ModulePlaceholder id={mod.id} />
  return <View />
}

/**
 * The next screen mounts right away, with a CSS entrance. Nothing here may wait
 * on a JS animation: when frames are scarce (the map's WebGL, a busy machine)
 * an exit-then-enter sequence leaves the stage blank.
 */
function Stage() {
  const route = useRoute()
  return (
    <main key={route} className="stage">
      <ErrorBoundary>
        <Suspense fallback={<div className="stage__loading" />}>
          <Screen route={route} />
        </Suspense>
      </ErrorBoundary>
    </main>
  )
}

export function App() {
  const session = useSession()
  const route = useRoute()
  const Public = PUBLIC[route]

  return (
    <MotionConfig reducedMotion="user">
      <ShellProvider>
        <Background />
        <AnimatePresence mode="wait">
          {Public ? (
            // Invitation and password links, terms, privacy and proposals work signed in or out.
            <Suspense key={route === 'privacidade' ? 'termos' : route} fallback={null}>
              <Public />
            </Suspense>
          ) : session === undefined ? null : session ? (
            <motion.div
              key="shell"
              className="shell"
              initial={{ opacity: 0, scale: 0.98, filter: 'blur(10px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
              exit={{ opacity: 0, scale: 0.98, filter: 'blur(10px)' }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <TopBar />
              <Dock />
              <Stage />
              <CommandPalette />
            </motion.div>
          ) : (
            <LoginView key="login" />
          )}
        </AnimatePresence>
        <ConnectionBanner />
        <Toasts />
      </ShellProvider>
    </MotionConfig>
  )
}
