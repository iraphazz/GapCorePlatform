import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RefreshCw, TriangleAlert } from 'lucide-react'

const RELOADED_AT = 'gapcore:chunk-reload'
const RELOAD_EVERY_MS = 30_000

const isChunkError = (err: Error) => /dynamically imported module|importing a module script|module script failed|loading chunk/i.test(err.message)

/**
 * A new deploy (or a dev server restart) removes the code files the open page
 * points to, and a fresh page fixes it. Only reloads when the site is up, so a
 * network failure keeps the message on screen instead of the browser's error
 * page, and at most once in a while, so it can't loop.
 */
async function reloadForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0)
    if (Date.now() - last < RELOAD_EVERY_MS) return
    const res = await fetch(window.location.pathname, { method: 'HEAD', cache: 'no-store' })
    if (!res.ok) return
    sessionStorage.setItem(RELOADED_AT, String(Date.now()))
    window.location.reload()
  } catch {
    // Offline or storage blocked: the message stays, with its button.
  }
}

/**
 * Without a boundary React removes the whole app on any error, leaving a blank
 * page until F5. This keeps the app standing and says what happened.
 * It is mounted around each screen (keyed by route, so leaving the screen
 * clears it) and around the whole app as a last resort.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[gapcore] screen failed', error, info.componentStack)
    if (isChunkError(error)) void reloadForNewVersion()
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="placeholder" role="alert" style={{ ['--h' as string]: 24 }}>
        <div className="placeholder__card glass">
          <span className="placeholder__icon">
            <TriangleAlert size={34} strokeWidth={1.7} />
          </span>
          <h1>Não conseguimos abrir esta tela</h1>
          <p>Pode ser uma falha na conexão. Seus dados estão seguros: é só carregar de novo.</p>
          <button className="glass-btn glass-btn--primary" onClick={() => window.location.reload()}>
            <RefreshCw size={15} /> Carregar de novo
          </button>
        </div>
      </div>
    )
  }
}
