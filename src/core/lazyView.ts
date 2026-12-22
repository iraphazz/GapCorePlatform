import { lazy, type ComponentType } from 'react'

const RETRY_MS = 600

/**
 * `React.lazy` for a screen, trying once more before giving up: a screen's code
 * can fail to arrive (a flaky network, a new deploy, the dev server restarting).
 * If it still fails, the ErrorBoundary around the screen takes over.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyView<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      return await load()
    } catch {
      await new Promise((r) => setTimeout(r, RETRY_MS))
      return load()
    }
  })
}
