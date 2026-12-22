import { useEffect, type RefObject } from 'react'
import { useQuality } from '@/core/perf/quality'

/**
 * Real edge refraction for liquid glass (Chromium only — other engines keep
 * the frosted CSS fallback from `.glass`).
 *
 * For each element we render a displacement map of its rounded-rect "bezel":
 * pixels near the edge sample the backdrop closer to the centre, like a convex
 * lens. Params mirror the Sketch kit's glass blur (distortion ≈ 0.3–0.4,
 * depth ≈ 0.8–0.9, chromatic aberration on some surfaces).
 */
export interface RefractionOptions {
  /** Corner radius in px (use a large number for capsules). */
  radius?: number
  /** Width of the refracting edge band, px. */
  bezel?: number
  /** Displacement strength, px. */
  strength?: number
  /** Split RGB channels at the edge. 0 = off. */
  aberration?: number
  /** Frost blur applied after refraction, px. */
  blur?: number
  saturate?: number
}

const SVG_NS = 'http://www.w3.org/2000/svg'
let host: SVGSVGElement | null = null
let uid = 0

export const supportsRefraction = (() => {
  if (typeof navigator === 'undefined') return false
  const brands = (navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }).userAgentData?.brands
  return !!brands?.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand))
})()

function getHost() {
  if (!host) {
    host = document.createElementNS(SVG_NS, 'svg')
    host.setAttribute('aria-hidden', 'true')
    host.setAttribute('width', '0')
    host.setAttribute('height', '0')
    host.style.position = 'absolute'
    host.style.pointerEvents = 'none'
    document.body.appendChild(host)
  }
  return host
}

function renderMap(w: number, h: number, radius: number, bezel: number) {
  const k = Math.min(1, 320 / Math.max(w, h))
  const cw = Math.max(2, Math.round(w * k))
  const ch = Math.max(2, Math.round(h * k))
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(cw, ch)
  const r = Math.min(radius, w / 2, h / 2)
  const hw = w / 2
  const hh = h / 2

  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const px = (x + 0.5) / k - hw
      const py = (y + 0.5) / k - hh
      const qx = Math.abs(px) - (hw - r)
      const qy = Math.abs(py) - (hh - r)
      const ox = Math.max(qx, 0)
      const oy = Math.max(qy, 0)
      // Signed distance to the rounded rect (negative inside).
      const sd = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r
      const d = -sd

      let dx = 0
      let dy = 0
      if (d >= 0 && d < bezel) {
        let nx: number
        let ny: number
        if (qx > 0 && qy > 0) {
          const len = Math.hypot(qx, qy) || 1
          nx = (qx / len) * Math.sign(px)
          ny = (qy / len) * Math.sign(py)
        } else if (qx > qy) {
          nx = Math.sign(px)
          ny = 0
        } else {
          nx = 0
          ny = Math.sign(py)
        }
        // Circular-arc bezel profile: steep at the rim, flat towards the centre.
        const t = 1 - d / bezel
        const mag = 1 - Math.sqrt(1 - t * t)
        dx = -nx * mag
        dy = -ny * mag
      }
      const i = (y * cw + x) * 4
      img.data[i] = 128 + dx * 127
      img.data[i + 1] = 128 + dy * 127
      img.data[i + 2] = 128
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas.toDataURL()
}

function buildFilter(id: string, w: number, h: number, o: Required<RefractionOptions>) {
  const f = document.createElementNS(SVG_NS, 'filter')
  f.setAttribute('id', id)
  f.setAttribute('x', '0')
  f.setAttribute('y', '0')
  f.setAttribute('width', String(w))
  f.setAttribute('height', String(h))
  f.setAttribute('filterUnits', 'userSpaceOnUse')
  f.setAttribute('primitiveUnits', 'userSpaceOnUse')
  f.setAttribute('color-interpolation-filters', 'sRGB')

  const map = renderMap(w, h, o.radius, o.bezel)
  const ab = o.aberration
  const channels = ab
    ? [
        { s: o.strength, m: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', n: 'r' },
        { s: o.strength * (1 - ab * 0.08), m: '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', n: 'g' },
        { s: o.strength * (1 - ab * 0.16), m: '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', n: 'b' },
      ]
    : [{ s: o.strength, m: '', n: 'out' }]

  let markup = `<feImage href="${map}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>`
  for (const c of channels) {
    markup += `<feDisplacementMap in="SourceGraphic" in2="map" scale="${c.s}" xChannelSelector="R" yChannelSelector="G" result="d${c.n}"/>`
    if (c.m) markup += `<feColorMatrix in="d${c.n}" type="matrix" values="${c.m}" result="${c.n}"/>`
  }
  if (ab) {
    markup += `<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/>`
  }
  f.innerHTML = markup
  return f
}

/**
 * - `always`: small fixed chrome (dock, search). Kept on in `high` and `balanced`.
 * - `hover`: large surfaces. Only refract while the pointer is over them, and
 *   only in `high` — an SVG backdrop filter is rasterised on the CPU every
 *   frame the backdrop moves, so it must stay off idle surfaces.
 */
export type RefractionMode = false | 'always' | 'hover'

export function useRefraction(
  ref: RefObject<HTMLElement | null>,
  options: RefractionOptions = {},
  mode: RefractionMode = 'always',
) {
  const quality = useQuality()
  const allowed = supportsRefraction && (quality === 'high' || (quality === 'balanced' && mode === 'always'))
  const { radius = 28, bezel = 22, strength = 38, blur = 6, saturate = 1.9 } = options
  // Chromatic aberration triples the filter cost; reserve it for the top tier.
  const aberration = quality === 'high' ? (options.aberration ?? 0) : 0

  useEffect(() => {
    const el = ref.current
    if (!el || !mode || !allowed) return
    const id = `lg-${++uid}`
    const value = `url(#${id}) blur(${blur}px) saturate(${saturate})`
    let filter: SVGFilterElement | null = null
    let lastW = 0
    let lastH = 0
    let timer = 0
    let active = mode === 'always'

    const build = () => {
      const w = Math.round(el.offsetWidth)
      const h = Math.round(el.offsetHeight)
      if (!w || !h || (w === lastW && h === lastH)) return
      lastW = w
      lastH = h
      const next = buildFilter(id, w, h, { radius, bezel, strength, aberration, blur, saturate })
      if (filter) filter.replaceWith(next)
      else getHost().appendChild(next)
      filter = next
    }

    const sync = () => {
      if (active) {
        build()
        el.style.setProperty('backdrop-filter', value)
        el.style.setProperty('-webkit-backdrop-filter', value)
      } else {
        el.style.removeProperty('backdrop-filter')
        el.style.removeProperty('-webkit-backdrop-filter')
      }
    }

    const ro = new ResizeObserver(() => {
      clearTimeout(timer)
      timer = window.setTimeout(() => active && build(), lastW ? 120 : 0)
    })
    ro.observe(el)

    const enter = () => {
      active = true
      sync()
    }
    const leave = () => {
      active = false
      sync()
    }
    if (mode === 'hover') {
      el.addEventListener('pointerenter', enter)
      el.addEventListener('pointerleave', leave)
    }
    sync()

    return () => {
      ro.disconnect()
      clearTimeout(timer)
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
      filter?.remove()
      el.style.removeProperty('backdrop-filter')
      el.style.removeProperty('-webkit-backdrop-filter')
    }
  }, [ref, mode, allowed, radius, bezel, strength, aberration, blur, saturate])
}
