import { useId } from 'react'
import { motion } from 'motion/react'

// Company mark (wing + rising arrow), vectorised from the official logo.
const VIEWBOX = '0 0 609.9 455.2'
const WING = 'M427.7 1Q433.6 0.1 446.2 0.1Q458.9 0 464.4 0.8Q469.9 1.7 476.2 3.4Q482.4 5.1 487.9 7.6Q493.4 10.1 497.6 12.8Q501.9 15.4 508 21.3Q514.1 27.1 524.1 41.6Q534.1 56.1 551 84.1Q567.9 112 583 140.6Q598.2 169.1 604 181.7Q609.9 194.3 609.9 195.6Q609.9 196.9 600.9 185Q591.9 173 578.2 156.6Q564.4 140.1 557 132.6Q549.5 125.1 541.2 118.2Q532.9 111.2 526.6 107.2Q520.3 103.1 513.1 100.4Q505.9 97.7 498.5 96.9Q491 96.1 485.5 96.9Q479.9 97.7 476.4 98.7Q472.9 99.7 465.1 103.9Q457.3 108.1 453.1 111.4Q448.9 114.8 443.9 119.6Q438.9 124.5 395.4 175.7Q351.9 226.8 329.1 252.5Q306.3 278.1 291.1 293.5Q275.9 308.8 257.1 325.5Q238.3 342.1 225.2 352.1Q212.1 362.1 200.9 369.6Q189.8 377.1 175.3 385.6Q160.8 394.1 149.2 400.1Q137.6 406.1 126.4 411.1Q115.3 416.1 104.6 420.2Q93.9 424.3 77.9 429.4Q61.9 434.5 57.4 435.6Q52.9 436.7 51.4 436.6Q49.9 436.5 64.3 422.8Q78.8 409.1 92.9 392.1Q107 375.1 192 257.8Q276.9 140.6 297.1 113.3Q317.3 86.1 331.6 68.4Q345.9 50.7 352.7 43.4Q359.5 36.1 363.7 32.4Q367.9 28.6 377.6 21.9Q387.3 15.1 392.2 12.6Q397 10.1 403.5 7.6Q409.9 5.1 415.9 3.5Q421.9 1.8 427.7 1Z'
const ARROW = 'M456.7 218.3Q549.4 178.1 550.2 177.7Q550.9 177.4 551.5 177.7Q552.1 178.1 551.5 180Q550.9 181.8 544.3 196.5Q537.7 211.1 498.8 292.2Q459.9 373.4 459.3 372.2Q458.6 371.1 456.9 336.1Q455.2 301.1 454.5 300Q453.9 298.9 412.9 338.1Q371.9 377.2 354.7 391.7Q337.5 406.1 326.9 413.6Q316.3 421.1 310.3 424.6Q304.3 428.1 294.2 433.1Q284.2 438.1 275.6 441.5Q266.9 444.8 254.4 448.2Q241.9 451.6 227.4 453.3Q212.9 455.1 111.9 455.1Q10.9 455.2 5.5 454.7Q0 454.1 41 447.7Q81.9 441.3 111.5 434.7Q141.1 428.1 152.9 424.6Q164.8 421.1 179 416.1Q193.2 411.1 209.1 404.5Q224.9 397.8 238.8 391Q252.8 384.1 277.8 369.7Q302.9 355.3 327.4 339.4Q351.9 323.5 371.4 309.9Q390.9 296.3 413.8 279.2Q436.7 262.1 435.3 261.5Q433.9 260.9 399.4 260.8Q364.9 260.6 363.8 260.4Q362.7 260.1 363.3 259.3Q363.9 258.5 456.7 218.3Z'

/** The bare mark, in `currentColor`. */
export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox={VIEWBOX} width={size} height={(size * 455.2) / 609.9} className={className} aria-hidden fill="currentColor">
      <path d={WING} />
      <path d={ARROW} />
    </svg>
  )
}

/** App icon: the mark on a dark glass tile, drawn in on mount; the arrow lifts on hover. */
export function Logo({ size = 34 }: { size?: number }) {
  const mark = size * 0.72
  const clip = `logo-reveal-${useId().replace(/:/g, '')}`
  return (
    <motion.div
      className="logo"
      style={{ width: size, height: size, borderRadius: size * 0.3 }}
      initial="rest"
      animate="rest"
      whileHover="hover"
      whileTap={{ scale: 0.92 }}
    >
      <svg viewBox={VIEWBOX} width={mark} height={(mark * 455.2) / 609.9} aria-label="GapCore" role="img" fill="currentColor">
        <defs>
          <clipPath id={clip}>
            <motion.rect
              x="0"
              y="0"
              height="456"
              initial={{ width: 0 }}
              animate={{ width: 610 }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
            />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clip})`}>
          <path d={WING} />
          <motion.path
            d={ARROW}
            className="logo__arrow"
            variants={{ rest: { x: 0, y: 0 }, hover: { x: 22, y: -22 } }}
            transition={{ type: 'spring', stiffness: 400, damping: 14 }}
          />
        </g>
      </svg>
    </motion.div>
  )
}
