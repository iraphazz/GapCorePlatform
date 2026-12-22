import { useEffect, useRef } from 'react'
import { animate } from 'motion/react'

const defaultFormat = (n: number) => Math.round(n).toLocaleString('pt-BR')

/** Animates a number from what is currently shown to `value` every time it changes. */
export function CountUp({
  value,
  format = defaultFormat,
  duration = 1.1,
}: {
  value: number
  format?: (n: number) => string
  duration?: number
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const shown = useRef(0)
  const fmt = useRef(format)
  fmt.current = format

  useEffect(() => {
    const controls = animate(shown.current, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        shown.current = v
        if (ref.current) ref.current.textContent = fmt.current(v)
      },
    })
    return () => controls.stop()
  }, [value, duration])

  return <span ref={ref}>{format(shown.current)}</span>
}
