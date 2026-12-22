/**
 * Global pointer state shared by every animated surface.
 * One listener for the whole app; consumers read `pointer` inside their own rAF work.
 */
export interface PointerState {
  x: number
  y: number
  /** Normalised -1..1 relative to the viewport centre. */
  nx: number
  ny: number
  /** Smoothed speed in px/frame — handy for "energy" effects. */
  speed: number
  inside: boolean
  lastMove: number
}

export const pointer: PointerState = {
  x: typeof window === 'undefined' ? 0 : window.innerWidth / 2,
  y: typeof window === 'undefined' ? 0 : window.innerHeight / 3,
  nx: 0,
  ny: 0,
  speed: 0,
  inside: false,
  lastMove: 0,
}

type Listener = (p: PointerState) => void
const listeners = new Set<Listener>()

export function onPointer(fn: Listener) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

let installed = false

export function installPointer() {
  if (installed || typeof window === 'undefined') return
  installed = true

  window.addEventListener(
    'pointermove',
    (e) => {
      const dx = e.clientX - pointer.x
      const dy = e.clientY - pointer.y
      pointer.speed = pointer.speed * 0.8 + Math.hypot(dx, dy) * 0.2
      pointer.x = e.clientX
      pointer.y = e.clientY
      pointer.nx = (e.clientX / window.innerWidth) * 2 - 1
      pointer.ny = (e.clientY / window.innerHeight) * 2 - 1
      pointer.inside = true
      pointer.lastMove = performance.now()
      listeners.forEach((fn) => fn(pointer))
    },
    { passive: true },
  )

  document.documentElement.addEventListener('pointerleave', () => {
    pointer.inside = false
    listeners.forEach((fn) => fn(pointer))
  })
}

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
