import { createElement, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { useProximity } from '@/core/motion/proximity'
import { useRefraction, type RefractionMode, type RefractionOptions } from '@/core/glass/refraction'
import { useQuality } from '@/core/perf/quality'
import { useThemeHue } from '@/core/theme'

type Tag = 'div' | 'section' | 'article' | 'aside' | 'nav' | 'header' | 'button'

export interface GlassProps extends HTMLAttributes<HTMLElement> {
  as?: Tag
  children?: ReactNode
  /** Max hover tilt in degrees. */
  tilt?: number
  /** How far (px) the pointer is "felt" before hovering. */
  reach?: number
  /** Enable true edge refraction (Chromium). Pass options to tune it. */
  refract?: boolean | RefractionOptions
  /** `hover` (default) refracts only while hovered; `always` for small fixed chrome. */
  refractMode?: Exclude<RefractionMode, false>
  strong?: boolean
  pill?: boolean
  interactive?: boolean
  /** Corner radius in px. */
  radius?: number
  /** Optional hue that tints the glass (0–360). */
  hue?: number
  style?: CSSProperties
  type?: 'button' | 'submit'
}

export function Glass({
  as = 'div',
  children,
  tilt = 0,
  reach = 260,
  refract = false,
  refractMode = 'hover',
  strong,
  pill,
  interactive,
  radius,
  hue,
  className = '',
  style,
  ...rest
}: GlassProps) {
  const quality = useQuality()
  const themedHue = useThemeHue(hue ?? 0)
  if (quality === 'low') tilt = 0
  const ref = useProximity<HTMLElement>({ radius: reach, tilt })
  const refractOpts: RefractionOptions = typeof refract === 'object' ? refract : {}
  useRefraction(ref, { radius: pill ? 999 : radius, ...refractOpts }, refract ? refractMode : false)

  const cls = [
    'glass',
    tilt && 'glass--tilt',
    strong && 'glass--strong',
    pill && 'glass--pill',
    interactive && 'glass--interactive',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  const vars: Record<string, string | number> = {}
  if (radius !== undefined) vars['--r'] = `${radius}px`
  if (hue !== undefined) vars['--tint'] = `hsl(${themedHue} 80% 62% / 0.1)`

  return createElement(
    as,
    { ref, className: cls, style: { ...vars, ...style }, ...rest },
    <span className="glass__fx" aria-hidden>
      <i />
      <i className="glass__orb" />
    </span>,
    <span className="glass__rim" aria-hidden>
      <i />
    </span>,
    children,
  )
}
