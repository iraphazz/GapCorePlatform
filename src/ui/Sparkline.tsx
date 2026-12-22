import { useId, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useThemeHue } from '@/core/theme'

/** Smooth area sparkline with a pointer-tracking crosshair. */
export function Sparkline({
  data,
  hue: moduleHue = 266,
  height = 56,
  format = (n: number) => n.toLocaleString('pt-BR'),
}: {
  data: number[]
  hue?: number
  height?: number
  format?: (n: number) => string
}) {
  const hue = useThemeHue(moduleHue)
  const id = useId().replace(/:/g, '')
  const ref = useRef<SVGSVGElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const W = 200
  const H = height
  const pad = 4

  const { points, line, area } = useMemo(() => {
    const min = Math.min(...data)
    const max = Math.max(...data)
    const span = max - min || 1
    const pts = data.map((v, i) => [
      (i / (data.length - 1)) * W,
      pad + (1 - (v - min) / span) * (H - pad * 2),
    ])
    // Catmull-Rom → cubic bezier for a soft curve.
    let d = `M${pts[0][0]},${pts[0][1]}`
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] ?? pts[i]
      const p1 = pts[i]
      const p2 = pts[i + 1]
      const p3 = pts[i + 2] ?? p2
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
      d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`
    }
    return { points: pts, line: d, area: `${d} L${W},${H} L0,${H} Z` }
  }, [data, H])

  const stroke = `hsl(${hue} 90% 70%)`
  const p = hover !== null ? points[hover] : null

  return (
    <div className="spark" style={{ position: 'relative', height }}>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        width="100%"
        height={H}
        style={{ overflow: 'visible', display: 'block' }}
        onPointerMove={(e) => {
          const r = ref.current!.getBoundingClientRect()
          const t = (e.clientX - r.left) / r.width
          setHover(Math.max(0, Math.min(data.length - 1, Math.round(t * (data.length - 1)))))
        }}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id={`a${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={stroke} stopOpacity="0.38" />
            <stop offset="1" stopColor={stroke} stopOpacity="0" />
          </linearGradient>
          <filter id={`g${id}`} x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <clipPath id={`c${id}`}>
            <motion.rect
              x={-10}
              y={-20}
              height={H + 40}
              initial={{ width: 0 }}
              animate={{ width: W + 20 }}
              transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
            />
          </clipPath>
        </defs>
        <g clipPath={`url(#c${id})`}>
          <motion.path
            d={area}
            fill={`url(#a${id})`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1, delay: 0.4 }}
          />
          <path
            d={line}
            fill="none"
            stroke={stroke}
            strokeWidth="5"
            opacity="0.45"
            filter={`url(#g${id})`}
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line}
            fill="none"
            stroke={stroke}
            strokeWidth="2"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </g>
        {p && (
          <line
            x1={p[0]}
            x2={p[0]}
            y1={0}
            y2={H}
            stroke="white"
            strokeOpacity="0.25"
            strokeDasharray="2 3"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <AnimatePresence>
        {p && (
          <motion.div
            key="dot"
            className="spark__dot"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1, left: `${(p[0] / W) * 100}%`, top: p[1] }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 32 }}
            style={{ ['--c' as string]: stroke }}
          >
            <span className="spark__tip">{format(data[hover!])}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
