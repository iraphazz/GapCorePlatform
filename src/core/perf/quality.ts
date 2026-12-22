import { useSyncExternalStore } from 'react'

/**
 * Adaptive visual quality.
 *
 *  high      every effect, live edge refraction on fixed chrome + cards on hover
 *  balanced  refraction only on the dock / search, spotlight eased at 30 fps
 *  low       no refraction, no tilt, cheaper frost
 *
 * Starts from a hardware guess, then steps down on its own if the frame rate
 * stays low. `?quality=high|balanced|low` or `setQuality()` pins a tier.
 */
export type Quality = 'high' | 'balanced' | 'low'

const ORDER: Quality[] = ['high', 'balanced', 'low']
const STORAGE_KEY = 'gapcore.quality'

let quality: Quality = 'high'
let pinned = false
const listeners = new Set<() => void>()

function apply(q: Quality) {
  quality = q
  document.documentElement.dataset.quality = q
  listeners.forEach((l) => l())
}

function guess(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const cores = nav.hardwareConcurrency ?? 8
  const memory = nav.deviceMemory ?? 8
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'low'
  if (cores <= 4 || memory <= 4) return 'balanced'
  return 'high'
}

export function initQuality() {
  const fromUrl = new URLSearchParams(location.search).get('quality') as Quality | null
  let stored: Quality | null = null
  try {
    stored = localStorage.getItem(STORAGE_KEY) as Quality | null
  } catch {
    /* storage unavailable */
  }
  const forced = [fromUrl, stored].find((q): q is Quality => !!q && ORDER.includes(q))
  pinned = !!forced
  apply(forced ?? guess())
}

/** Pin a tier (persisted). Pass `null` to go back to automatic. */
export function setQuality(q: Quality | null) {
  try {
    if (q) localStorage.setItem(STORAGE_KEY, q)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage unavailable */
  }
  pinned = !!q
  apply(q ?? guess())
}

export const getQuality = () => quality

export function useQuality() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => quality,
  )
}

/* ── Frame-rate watchdog ──────────────────────────────────────────────── */

const WARMUP_MS = 2500
const WINDOW_MS = 2500
const SLOW_FPS = 42
const startedAt = performance.now()
let windowStart = 0
let frames = 0

/**
 * Fed by the background render loop (it runs every frame anyway).
 * Drops one tier after a sustained slow window; never steps back up on its own.
 */
export function reportFrame(now: number) {
  if (pinned || now - startedAt < WARMUP_MS || document.hidden) return
  if (!windowStart) windowStart = now
  frames++
  const elapsed = now - windowStart
  if (elapsed < WINDOW_MS) return
  const fps = (frames * 1000) / elapsed
  frames = 0
  windowStart = now
  const i = ORDER.indexOf(quality)
  if (fps < SLOW_FPS && i < ORDER.length - 1) {
    console.info(`[gapcore] ${fps.toFixed(0)} fps — lowering visual quality to "${ORDER[i + 1]}"`)
    apply(ORDER[i + 1])
  }
}

/** Gaps longer than this (tab switch, breakpoint) restart the window. */
export function resetFrameWindow() {
  windowStart = 0
  frames = 0
}
