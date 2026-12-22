import { useEffect, useRef } from 'react'
import { installPointer, onPointer, pointer, prefersReducedMotion } from './pointer'

/**
 * Proximity engine — a single rAF loop that lights every registered surface
 * according to how close the pointer is, even before it is hovered.
 *
 * Everything it writes is compositor-only, so following the cursor never
 * repaints a panel or restyles its subtree:
 *   - `.glass__fx > i` / `.glass__rim > i`: translate + opacity of the light blobs
 *   - the surface itself: inline tilt transform, and `.is-lit` while in reach
 */
interface Entry {
  el: HTMLElement
  radius: number
  tilt: number
  // smoothed state
  mx: number
  my: number
  prox: number
  tx: number
  ty: number
  rect?: DOMRect
  /** Light blobs that follow the pointer (`.glass__fx > i`, `.glass__rim > i`). */
  lights: HTMLElement[]
  lit: boolean
  dirty: boolean
}

const entries = new Set<Entry>()
let raf = 0
let idleFrames = 0

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function frame() {
  raf = 0
  // Phase 1 — read every rect before writing anything (avoids layout thrash).
  for (const e of entries) e.rect = e.el.getBoundingClientRect()

  let moving = false
  for (const e of entries) {
    const r = e.rect!
    e.dirty = false
    // Off-screen surfaces sleep.
    if (r.bottom < 0 || r.top > window.innerHeight) continue

    const px = pointer.x - r.left
    const py = pointer.y - r.top
    const dx = Math.max(r.left - pointer.x, 0, pointer.x - r.right)
    const dy = Math.max(r.top - pointer.y, 0, pointer.y - r.bottom)
    const dist = Math.hypot(dx, dy)
    const inside = dist === 0 && pointer.inside

    const targetProx = pointer.inside ? Math.max(0, 1 - dist / e.radius) ** 2 : 0
    // Out of reach and fully settled: freeze, so the surface is not repainted.
    if (targetProx === 0 && e.prox < 0.01 && Math.abs(e.tx) + Math.abs(e.ty) < 0.01) {
      if (e.lit || e.tx !== 0 || e.ty !== 0) {
        e.prox = e.tx = e.ty = 0
        e.dirty = true
      }
      continue
    }
    // Entering reach: start the light where the pointer is, not where it left.
    if (!e.lit) {
      e.mx = px
      e.my = py
    }

    const cx = Math.min(Math.max(px / r.width, 0), 1) - 0.5
    const cy = Math.min(Math.max(py / r.height, 0), 1) - 0.5
    const targetTx = inside ? cx * e.tilt : 0
    const targetTy = inside ? -cy * e.tilt : 0

    const nmx = lerp(e.mx, px, 0.28)
    const nmy = lerp(e.my, py, 0.28)
    const nprox = lerp(e.prox, targetProx, 0.16)
    const ntx = lerp(e.tx, targetTx, 0.12)
    const nty = lerp(e.ty, targetTy, 0.12)

    if (
      Math.abs(nmx - e.mx) + Math.abs(nmy - e.my) > 0.1 ||
      Math.abs(nprox - e.prox) > 0.001 ||
      Math.abs(ntx - e.tx) + Math.abs(nty - e.ty) > 0.01
    ) {
      moving = true
    }

    e.mx = nmx
    e.my = nmy
    e.prox = nprox
    e.tx = ntx
    e.ty = nty
    e.dirty = true
  }

  // Phase 2 — write (compositor-only properties).
  for (const e of entries) {
    if (!e.dirty) continue
    const lit = e.prox > 0
    if (lit !== e.lit) {
      e.lit = lit
      e.el.classList.toggle('is-lit', lit)
    }
    if (lit) {
      const pos = `${e.mx.toFixed(1)}px ${e.my.toFixed(1)}px`
      const opacity = e.prox.toFixed(3)
      for (const l of e.lights) {
        l.style.translate = pos
        l.style.opacity = opacity
      }
    }
    if (e.tilt) {
      e.el.style.transform =
        e.tx || e.ty ? `perspective(1100px) rotateX(${e.ty.toFixed(2)}deg) rotateY(${e.tx.toFixed(2)}deg)` : ''
    }
  }

  // Keep running a little after the pointer stops so everything settles.
  idleFrames = moving ? 0 : idleFrames + 1
  if (idleFrames < 20) schedule()
}

function schedule() {
  if (!raf) raf = requestAnimationFrame(frame)
}

let wired = false
function wire() {
  if (wired) return
  wired = true
  installPointer()
  onPointer(() => {
    idleFrames = 0
    schedule()
  })
  window.addEventListener('scroll', schedule, { passive: true, capture: true })
  window.addEventListener('resize', schedule)
}

export interface ProximityOptions {
  /** Distance (px) at which the surface starts reacting. */
  radius?: number
  /** Max tilt in degrees while hovered. 0 disables tilt. */
  tilt?: number
}

export function useProximity<T extends HTMLElement = HTMLDivElement>({
  radius = 260,
  tilt = 0,
}: ProximityOptions = {}) {
  const ref = useRef<T>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    wire()
    const entry: Entry = {
      el,
      radius,
      tilt: prefersReducedMotion() ? 0 : tilt,
      mx: el.offsetWidth / 2,
      my: 0,
      prox: 0,
      tx: 0,
      ty: 0,
      lights: [...el.querySelectorAll<HTMLElement>(':scope > .glass__fx > i, :scope > .glass__rim > i')],
      lit: false,
      dirty: true,
    }
    entries.add(entry)
    schedule()
    return () => {
      entries.delete(entry)
      el.classList.remove('is-lit')
      el.style.transform = ''
    }
  }, [radius, tilt])

  return ref
}
