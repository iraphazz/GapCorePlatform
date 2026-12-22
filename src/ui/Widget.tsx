import type { ReactNode } from 'react'
import { Glass, type GlassProps } from './Glass'

/** Standard frame for home-screen widgets contributed by modules. */
export function Widget({
  title,
  subtitle,
  action,
  children,
  className = '',
  ...glass
}: {
  title?: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  children: ReactNode
} & GlassProps) {
  return (
    <Glass as="section" className={`widget ${className}`} {...glass}>
      {(title || action) && (
        <header className="widget__head">
          <div>
            {title && <h3 className="widget__title">{title}</h3>}
            {subtitle && <p className="widget__sub">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </Glass>
  )
}
