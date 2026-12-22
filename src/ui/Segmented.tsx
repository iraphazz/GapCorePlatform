import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { motion, useAnimationControls } from 'motion/react'

/**
 * Capsule menu with a liquid glass bubble: the bubble glides to the chosen
 * option and squishes like a drop on the way (kit: "segmented controls/over-glass").
 * Used for every tab-like menu, so they all move the same way.
 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [rect, setRect] = useState<{ x: number; w: number } | null>(null)
  const first = useRef(true)
  const drop = useAnimationControls()

  const measure = useCallback(() => {
    const el = box.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!el) return setRect(null)
    setRect((r) => (r && r.x === el.offsetLeft && r.w === el.offsetWidth ? r : { x: el.offsetLeft, w: el.offsetWidth }))
  }, [])

  // Re-measure when the choice, the labels or the size change (fonts, resizes).
  const labels = options.map((o) => o.label).join('|')
  useLayoutEffect(measure, [measure, value, labels])
  useLayoutEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [measure])

  // The squish: stretch along the way, settle with a little wobble.
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    void drop.start({
      scaleX: [1, 1.14, 0.96, 1.02, 1],
      scaleY: [1, 0.8, 1.06, 0.98, 1],
      transition: { duration: 0.55, times: [0, 0.3, 0.6, 0.8, 1], ease: 'easeOut' },
    })
  }, [value, drop])

  return (
    <div className="segmented" role="tablist" aria-label={label} ref={box}>
      {rect && (
        <motion.span
          className="segmented__thumb"
          aria-hidden
          initial={false}
          animate={{ x: rect.x, width: rect.w }}
          transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.9 }}
        >
          <motion.i animate={drop} />
        </motion.span>
      )}
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className={`segmented__opt ${o.value === value ? 'is-active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  )
}
