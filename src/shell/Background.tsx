import { useEffect, useRef } from 'react'
import { installPointer, pointer } from '@/core/motion/pointer'
import { getQuality, reportFrame, resetFrameWindow, useQuality, type Quality } from '@/core/perf/quality'
import { useTheme, type Theme } from '@/core/theme'

/**
 * Living backdrop on near-black: a slow graphite aurora with a hint of the
 * brand purple, a parallax grid where light pulses travel along the lines and
 * intersections twinkle, drifting dust, and a soft spotlight under the cursor.
 *
 * Performance — every glass panel re-blurs whatever changes behind it, so the
 * backdrop must be cheap to composite:
 *  - aurora + vignette are smooth gradients painted at 1/6 resolution;
 *  - grid, glow and spotlight are pre-rendered sprites, only blitted;
 *  - all motion shares one 30 fps tick (60 fps only while the pointer moves on
 *    the high tier), so glass re-blurs at most once per tick.
 */
export function Background() {
  const auroraRef = useRef<HTMLCanvasElement>(null)
  const fieldRef = useRef<HTMLCanvasElement>(null)
  const quality = useQuality()
  const theme = useTheme()

  useEffect(() => {
    installPointer()
    return startBackdrop(auroraRef.current!, fieldRef.current!, getQuality(), PALETTES[theme])
  }, [quality, theme])

  return (
    <div className="bg" aria-hidden>
      <canvas ref={auroraRef} className="bg__aurora" />
      <canvas ref={fieldRef} className="bg__canvas" />
      <div className="bg__grain" />
    </div>
  )
}

/* ── Scene description ─────────────────────────────────────────────────── */

const AURORA_SCALE = 1 / 6
const TICK = 1000 / 30

// Sizes/positions in vmax / vw / vh. Mostly graphite; one soft purple.
const BLOB_GEOMETRY = [
  { size: 62, x: (_w: number, v: number) => -12 * v, y: (_h: number, v: number) => -18 * v, dur: 26, delay: 0 },
  { size: 54, x: (w: number, v: number) => w - 54 * v + 14 * v, y: (_h: number, v: number) => 6 * v, dur: 32, delay: 8 },
  { size: 48, x: (w: number) => 0.22 * w, y: (h: number, v: number) => h - 48 * v + 26 * v, dur: 38, delay: 14 },
  { size: 30, x: (w: number) => 0.46 * w, y: (h: number) => 0.22 * h, dur: 22, delay: 4 },
]

/** Everything the canvas paints with, per theme. HSLA tuples are [h, s, l, a]. */
interface Palette {
  base: string
  washTop: [string, string]
  washBottom: [string, string]
  blobs: number[][]
  vignette: [string, string]
  grid: [string, string]
  spot: [string, string]
  glowCore: string
  glowMid: string
  glowEdge: string
  pulseTail: string
  pulseHead: (a: number) => string
  mote: (a: number) => string
  moteTint: (a: number) => string
}

const PALETTES: Record<Theme, Palette> = {
  night: {
    base: 'hsl(240, 8%, 3%)',
    washTop: ['hsl(250, 12%, 9%)', 'hsla(250, 12%, 9%, 0)'],
    washBottom: ['hsl(260, 14%, 7%)', 'hsla(260, 14%, 7%, 0)'],
    blobs: [
      [264, 45, 45, 0.24],
      [230, 12, 62, 0.11],
      [255, 22, 50, 0.13],
      [0, 0, 88, 0.05],
    ],
    vignette: ['hsla(240, 10%, 2%, 0)', 'hsla(240, 10%, 2%, 0.8)'],
    grid: ['hsla(0, 0%, 100%, 0.045)', 'hsla(0, 0%, 100%, 0)'],
    spot: ['hsla(250, 30%, 85%, 0.07)', 'hsla(250, 30%, 85%, 0)'],
    glowCore: 'hsla(0, 0%, 100%, 0.9)',
    glowMid: 'hsla(260, 70%, 85%, 0.45)',
    glowEdge: 'hsla(260, 70%, 75%, 0)',
    pulseTail: 'hsla(260, 60%, 85%, 0)',
    pulseHead: (a) => `hsla(260, 40%, 92%, ${0.55 * a})`,
    mote: (a) => `hsla(0, 0%, 100%, ${a})`,
    moteTint: (a) => `hsla(262, 70%, 82%, ${a})`,
  },
  // Clean off-white; orange only shows up in the small living details.
  sunrise: {
    base: 'hsl(30, 20%, 97%)',
    washTop: ['hsl(0, 0%, 100%)', 'hsla(0, 0%, 100%, 0)'],
    washBottom: ['hsl(0, 0%, 100%)', 'hsla(0, 0%, 100%, 0)'],
    blobs: [
      [22, 100, 60, 0.035],
      [30, 100, 62, 0.025],
      [18, 100, 62, 0.02],
      [0, 0, 100, 0.0],
    ],
    vignette: ['hsla(30, 15%, 90%, 0)', 'hsla(30, 12%, 88%, 0.35)'],
    grid: ['hsla(22, 40%, 40%, 0.07)', 'hsla(22, 40%, 40%, 0)'],
    spot: ['hsla(22, 100%, 60%, 0.07)', 'hsla(22, 100%, 60%, 0)'],
    glowCore: 'hsla(22, 100%, 50%, 0.9)',
    glowMid: 'hsla(22, 100%, 55%, 0.4)',
    glowEdge: 'hsla(22, 100%, 55%, 0)',
    pulseTail: 'hsla(22, 100%, 50%, 0)',
    pulseHead: (a) => `hsla(22, 100%, 50%, ${0.6 * a})`,
    mote: (a) => `hsla(22, 40%, 30%, ${a})`,
    moteTint: (a) => `hsla(22, 100%, 50%, ${a})`,
  },
}

const GRID = 56
const GRID_PAD = 40
const SPOT_R = 280
const GLOW_R = 18

const DETAIL: Record<Quality, { pulses: number; twinkles: number; dust: number }> = {
  high: { pulses: 7, twinkles: 6, dust: 26 },
  balanced: { pulses: 5, twinkles: 4, dust: 16 },
  low: { pulses: 3, twinkles: 2, dust: 0 },
}

const hsla = ([h, s, l, a]: number[], alpha = a) => `hsla(${h}, ${s}%, ${l}%, ${alpha})`
const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** Elliptical radial gradient fill (CSS `radial-gradient(rx ry at cx cy, …)`). */
function ellipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  stops: [number, string][],
  area: [number, number],
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(1, ry / rx)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
  for (const [o, c] of stops) g.addColorStop(o, c)
  ctx.fillStyle = g
  const sy = rx / ry
  ctx.fillRect(-cx, -cy * sy, area[0], area[1] * sy)
  ctx.restore()
}

function sprite(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w))
  c.height = Math.max(1, Math.ceil(h))
  return { canvas: c, ctx: c.getContext('2d')! }
}

function radialSprite(r: number, dpr: number, stops: [number, string][]) {
  const s = sprite(r * 2 * dpr, r * 2 * dpr)
  const R = r * dpr
  const g = s.ctx.createRadialGradient(R, R, 0, R, R, R)
  for (const [o, c] of stops) g.addColorStop(o, c)
  s.ctx.fillStyle = g
  s.ctx.fillRect(0, 0, s.canvas.width, s.canvas.height)
  return s.canvas
}

/** A light pulse running along one grid line. */
interface Pulse {
  vertical: boolean
  line: number // grid line index
  pos: number // px along the line (grid space)
  dir: 1 | -1
  speed: number // px/s
  tail: number
  travelled: number
  distance: number
}

interface Twinkle {
  i: number
  j: number
  age: number
  life: number
}

interface Mote {
  x: number
  y: number
  vy: number
  sway: number
  phase: number
  r: number
  a: number
  tint: boolean
}

/* ── Render loop ───────────────────────────────────────────────────────── */

function startBackdrop(auroraCanvas: HTMLCanvasElement, canvas: HTMLCanvasElement, tier: Quality, P: Palette) {
  const actx = auroraCanvas.getContext('2d', { alpha: false })!
  const ctx = canvas.getContext('2d')!
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const detail = reduced ? { pulses: 0, twinkles: 0, dust: 0 } : DETAIL[tier]
  let w = 0
  let h = 0
  let dpr = 1
  let raf = 0
  let lastTick = 0
  let lastStep = 0
  let lastScene = 0
  let nextPulse = 0
  let nextTwinkle = 0
  let fieldDirty = true
  // Smoothed parallax per depth + spotlight position.
  const far = { x: 0, y: 0 }
  const near = { x: 0, y: 0 }
  const glow = { x: pointer.x, y: pointer.y, a: 0 }
  const pulses: Pulse[] = []
  const twinkles: Twinkle[] = []
  let motes: Mote[] = []
  let gridSprite: HTMLCanvasElement
  let spotSprite: HTMLCanvasElement
  let glowSprite: HTMLCanvasElement

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    w = window.innerWidth
    h = window.innerHeight
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    auroraCanvas.width = Math.ceil(w * AURORA_SCALE)
    auroraCanvas.height = Math.ceil(h * AURORA_SCALE)
    lastScene = 0
    fieldDirty = true
    buildSprites()
    motes = Array.from({ length: detail.dust }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vy: rand(4, 11),
      sway: rand(4, 14),
      phase: Math.random() * Math.PI * 2,
      r: rand(0.5, 1.5),
      a: rand(0.08, 0.3),
      tint: Math.random() < 0.3,
    }))
  }

  const buildSprites = () => {
    // Grid with its radial fade baked in; padded so parallax never shows an edge.
    const gs = sprite((w + GRID_PAD * 2) * dpr, (h + GRID_PAD * 2) * dpr)
    gs.ctx.scale(dpr, dpr)
    const cx = w * 0.5 + GRID_PAD
    const cy = h * 0.4 + GRID_PAD
    const fade = gs.ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.55)
    fade.addColorStop(0, P.grid[0])
    fade.addColorStop(1, P.grid[1])
    gs.ctx.strokeStyle = fade
    gs.ctx.lineWidth = 1
    gs.ctx.beginPath()
    for (let x = 0.5; x < w + GRID_PAD * 2; x += GRID) {
      gs.ctx.moveTo(x, 0)
      gs.ctx.lineTo(x, h + GRID_PAD * 2)
    }
    for (let y = 0.5; y < h + GRID_PAD * 2; y += GRID) {
      gs.ctx.moveTo(0, y)
      gs.ctx.lineTo(w + GRID_PAD * 2, y)
    }
    gs.ctx.stroke()
    gridSprite = gs.canvas

    spotSprite = radialSprite(SPOT_R, dpr, [
      [0, P.spot[0]],
      [1, P.spot[1]],
    ])
    glowSprite = radialSprite(GLOW_R, dpr, [
      [0, P.glowCore],
      [0.18, P.glowMid],
      [1, P.glowEdge],
    ])
  }

  /* ── Aurora ── */

  const drawAurora = (t: number) => {
    actx.setTransform(AURORA_SCALE, 0, 0, AURORA_SCALE, 0, 0)
    actx.fillStyle = P.base
    actx.fillRect(0, 0, w, h)
    ellipse(actx, w * 0.5, h * -0.1, w * 1.2, h * 0.8, [[0, P.washTop[0]], [0.6, P.washTop[1]]], [w, h])
    ellipse(actx, w, h, w * 0.8, h * 0.6, [[0, P.washBottom[0]], [0.6, P.washBottom[1]]], [w, h])

    const v = Math.max(w, h) / 100
    for (const [bi, b] of BLOB_GEOMETRY.entries()) {
      // Ping-pong through the drift keyframes (0% → 50% → 100% → back).
      const u = reduced ? 0 : (1 - Math.cos((Math.PI * (t / 1000 + b.delay)) / b.dur)) / 2
      const k = u < 0.5 ? u * 2 : (u - 0.5) * 2
      const [dx, dy, s] =
        u < 0.5
          ? [k * 0.06 * w, k * 0.04 * h, 1 + k * 0.12]
          : [0.06 * w - k * 0.1 * w, 0.04 * h + k * 0.04 * h, 1.12 - k * 0.18]
      const r = (b.size * v * s) / 2
      const cx = b.x(w, v) + (b.size * v) / 2 + dx + far.x
      const cy = b.y(h, v) + (b.size * v) / 2 + dy + far.y
      const g = actx.createRadialGradient(cx, cy, 0, cx, cy, r)
      g.addColorStop(0, hsla(P.blobs[bi]))
      g.addColorStop(1, hsla(P.blobs[bi], 0))
      actx.fillStyle = g
      actx.fillRect(cx - r, cy - r, r * 2, r * 2)
    }

    const d = Math.SQRT2 / 2
    ellipse(actx, w / 2, h / 2, w * d, h * d, [[0.5, P.vignette[0]], [1, P.vignette[1]]], [w, h])
  }

  /* ── Living details ── */

  const linesX = () => Math.ceil((w + GRID_PAD * 2) / GRID)
  const linesY = () => Math.ceil((h + GRID_PAD * 2) / GRID)
  // Grid-space → screen, following the grid's parallax.
  const gx = (i: number) => near.x - GRID_PAD + 0.5 + i * GRID
  const gy = (j: number) => near.y - GRID_PAD + 0.5 + j * GRID
  // Same fade as the grid sprite, so details live where the grid is visible.
  const fadeAt = (x: number, y: number) => Math.max(0, 1 - Math.hypot(x - w * 0.5, y - h * 0.4) / (Math.max(w, h) * 0.55))

  const spawnPulse = () => {
    const vertical = Math.random() < 0.5
    const count = vertical ? linesX() : linesY()
    // Bias towards the centre, where the grid is brightest.
    const line = Math.round(count / 2 + (Math.random() + Math.random() - 1) * count * 0.45)
    const span = vertical ? h + GRID_PAD * 2 : w + GRID_PAD * 2
    const dir = Math.random() < 0.5 ? 1 : -1
    pulses.push({
      vertical,
      line,
      pos: dir === 1 ? rand(0, span * 0.5) : rand(span * 0.5, span),
      dir,
      speed: rand(70, 150),
      tail: rand(80, 160),
      travelled: 0,
      distance: rand(260, 640),
    })
  }

  const stepDetails = (t: number, dt: number) => {
    if (pulses.length < detail.pulses && t > nextPulse) {
      spawnPulse()
      nextPulse = t + rand(500, 1400)
    }
    for (let k = pulses.length - 1; k >= 0; k--) {
      const p = pulses[k]
      const d = p.speed * dt
      p.pos += d * p.dir
      p.travelled += d
      if (p.travelled > p.distance + p.tail) pulses.splice(k, 1)
    }

    if (twinkles.length < detail.twinkles && t > nextTwinkle) {
      twinkles.push({
        i: Math.round(linesX() / 2 + (Math.random() - 0.5) * linesX() * 0.8),
        j: Math.round(linesY() * 0.4 + (Math.random() - 0.5) * linesY() * 0.8),
        age: 0,
        life: rand(1.6, 2.8),
      })
      nextTwinkle = t + rand(350, 900)
    }
    for (let k = twinkles.length - 1; k >= 0; k--) {
      twinkles[k].age += dt
      if (twinkles[k].age > twinkles[k].life) twinkles.splice(k, 1)
    }

    for (const m of motes) {
      m.y -= m.vy * dt
      m.phase += dt * 0.6
      if (m.y < -10) {
        m.y = h + 10
        m.x = Math.random() * w
      }
    }
  }

  const drawDetails = () => {
    // Pulses: a fading tail plus a soft glowing head.
    ctx.lineCap = 'round'
    for (const p of pulses) {
      const fadeIn = Math.min(1, p.travelled / 60)
      const fadeOut = Math.min(1, Math.max(0, (p.distance + p.tail - p.travelled) / p.tail))
      const env = fadeIn * fadeOut
      const head = p.pos
      const tailEnd = head - p.tail * p.dir
      const [x1, y1, x2, y2] = p.vertical
        ? [gx(p.line), gy(0) + tailEnd, gx(p.line), gy(0) + head]
        : [gx(0) + tailEnd, gy(p.line), gx(0) + head, gy(p.line)]
      const a = env * fadeAt(x2, y2)
      if (a < 0.01) continue
      const g = ctx.createLinearGradient(x1, y1, x2, y2)
      g.addColorStop(0, P.pulseTail)
      g.addColorStop(1, P.pulseHead(a))
      ctx.strokeStyle = g
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(x1, y1)
      ctx.lineTo(x2, y2)
      ctx.stroke()
      ctx.globalAlpha = a
      ctx.drawImage(glowSprite, x2 - GLOW_R, y2 - GLOW_R, GLOW_R * 2, GLOW_R * 2)
      ctx.globalAlpha = 1
    }

    // Twinkling intersections.
    for (const tw of twinkles) {
      const x = gx(tw.i)
      const y = gy(tw.j)
      const a = Math.sin((tw.age / tw.life) * Math.PI) * 0.7 * fadeAt(x, y)
      if (a < 0.01) continue
      ctx.globalAlpha = a
      ctx.drawImage(glowSprite, x - GLOW_R * 0.7, y - GLOW_R * 0.7, GLOW_R * 1.4, GLOW_R * 1.4)
    }
    ctx.globalAlpha = 1

    // Dust.
    for (const m of motes) {
      const x = m.x + Math.sin(m.phase) * m.sway + near.x * 0.5
      const ma = m.a * (0.6 + 0.4 * Math.sin(m.phase * 2))
      ctx.fillStyle = m.tint ? P.moteTint(ma) : P.mote(ma)
      ctx.beginPath()
      ctx.arc(x, m.y + near.y * 0.5, m.r, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const drawField = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.drawImage(gridSprite, near.x - GRID_PAD, near.y - GRID_PAD, w + GRID_PAD * 2, h + GRID_PAD * 2)
    drawDetails()
    if (glow.a > 0.01) {
      ctx.globalAlpha = glow.a
      ctx.drawImage(spotSprite, glow.x - SPOT_R, glow.y - SPOT_R, SPOT_R * 2, SPOT_R * 2)
      ctx.globalAlpha = 1
    }
  }

  /** Eases `v` towards the target; returns true while it is still visibly moving. */
  const ease = (v: { x: number; y: number }, tx: number, ty: number, k: number) => {
    const dx = (tx - v.x) * k
    const dy = (ty - v.y) * k
    v.x += dx
    v.y += dy
    return Math.abs(dx) + Math.abs(dy) > 0.02
  }

  const tick = (t: number) => {
    raf = requestAnimationFrame(tick)
    if (t - lastTick > 250) resetFrameWindow()
    lastTick = t
    reportFrame(t)

    // 60 fps only while the pointer moves on the high tier; otherwise 30 fps.
    const lively = tier === 'high' && pointer.inside && t - pointer.lastMove < 600
    if (!lively && lastStep && t - lastStep < TICK - 4) return
    const step = lastStep ? Math.min((t - lastStep) / (1000 / 60), 4) : 1
    lastStep = t

    const e = 1 - Math.pow(0.95, step)
    const ge = 1 - Math.pow(0.9, step)
    ease(far, pointer.nx * -18, pointer.ny * -12, e)
    if (ease(near, pointer.nx * 26, pointer.ny * 18, e)) fieldDirty = true
    if (ease(glow, pointer.x, pointer.y, ge)) fieldDirty = true
    const ta = pointer.inside ? 1 : 0
    if (Math.abs(ta - glow.a) > 0.005) {
      glow.a += (ta - glow.a) * ge
      fieldDirty = true
    }

    // Scene tick: aurora + living details advance together at 30 fps.
    if (t - lastScene >= TICK - 4) {
      const dt = lastScene ? Math.min((t - lastScene) / 1000, 0.1) : 0
      lastScene = t
      drawAurora(t)
      if (detail.pulses || detail.dust) {
        stepDetails(t, dt)
        fieldDirty = true
      }
    }
    if (fieldDirty) {
      drawField()
      fieldDirty = false
    }
  }

  const onVisibility = () => {
    cancelAnimationFrame(raf)
    lastScene = 0
    if (!document.hidden) raf = requestAnimationFrame(tick)
  }

  resize()
  raf = requestAnimationFrame(tick)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    cancelAnimationFrame(raf)
    window.removeEventListener('resize', resize)
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
