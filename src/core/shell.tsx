import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { ShellApi } from './modules/types'
import { navigate } from './router'

export type Range = 'day' | 'week' | 'month'

export interface Toast {
  id: number
  message: string
  icon?: LucideIcon
  tone: 'info' | 'success'
  action?: { label: string; run: () => void }
}

interface ShellState extends ShellApi {
  paletteOpen: boolean
  setPaletteOpen: (open: boolean) => void
  toasts: Toast[]
  dismissToast: (id: number) => void
  range: Range
  setRange: (r: Range) => void
}

const ShellContext = createContext<ShellState | null>(null)
let toastId = 0

export function ShellProvider({ children }: { children: ReactNode }) {
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [range, setRange] = useState<Range>('week')

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const toast = useCallback<ShellApi['toast']>(
    (message, opts) => {
      const id = ++toastId
      setToasts((t) => [...t.slice(-3), { id, message, icon: opts?.icon, tone: opts?.tone ?? 'info', action: opts?.action }])
      window.setTimeout(() => dismissToast(id), opts?.action ? 10_000 : 3600)
    },
    [dismissToast],
  )

  const value = useMemo<ShellState>(
    () => ({
      navigate,
      toast,
      openPalette: () => setPaletteOpen(true),
      paletteOpen,
      setPaletteOpen,
      toasts,
      dismissToast,
      range,
      setRange,
    }),
    [toast, paletteOpen, toasts, dismissToast, range],
  )

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>
}

export function useShell() {
  const ctx = useContext(ShellContext)
  if (!ctx) throw new Error('useShell must be used inside <ShellProvider>')
  return ctx
}
