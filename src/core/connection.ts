import { useSyncExternalStore } from 'react'

/**
 * Is the API reachable? Fed by every `api()` call; while it is down the app
 * shows a banner and probes `/api/health` until it answers again.
 *
 *   up        — last call reached the API
 *   down      — network error or the proxy had nothing behind it
 *   degraded  — the API answers but its database does not
 */
export type Connection = 'up' | 'down' | 'degraded'

let state: Connection = 'up'
const listeners = new Set<() => void>()
const recoverers = new Set<() => void>()
let timer: number | undefined
let probing = false

/** Dev session without a backend: stop reporting and probing (see `silence`). */
let silenced = false

function set(next: Connection) {
  if (silenced && next !== 'up') return
  if (next === state) return
  const recovered = state !== 'up' && next === 'up'
  state = next
  listeners.forEach((l) => l())
  if (next === 'up') {
    window.clearTimeout(timer)
    timer = undefined
  } else if (timer === undefined) {
    schedule()
  }
  if (recovered) recoverers.forEach((r) => r())
}

function schedule(ms = 4000) {
  timer = window.setTimeout(probe, ms)
}

/** Asks the health endpoint directly (not through api(), to avoid feedback loops). */
export async function probe() {
  if (probing) return
  probing = true
  try {
    const res = await fetch('/api/health', { cache: 'no-store' })
    const body = await res.json().catch(() => null)
    if (res.ok) set('up')
    else set(body?.db === 'down' ? 'degraded' : 'down')
  } catch {
    set('down')
  } finally {
    probing = false
    if (state !== 'up') schedule()
  }
}

export const reportUp = () => {
  // A successful call only proves the API is up; a degraded DB is confirmed by the probe.
  if (state === 'down') set('up')
}

export const reportDown = () => set('down')

/**
 * Stops the banner and the health probe for good. Used by the local dev
 * session (`auth.ts`), which runs without a backend on purpose.
 */
export function silence() {
  set('up')
  silenced = true
  window.clearTimeout(timer)
  timer = undefined
}

/** Runs `fn` whenever the API comes back after being unreachable. */
export function onRecover(fn: () => void) {
  recoverers.add(fn)
  return () => recoverers.delete(fn)
}

export function useConnection() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}
