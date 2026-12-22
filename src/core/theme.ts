import { useSyncExternalStore } from 'react'

/**
 * Platform themes. The active one is written to `<html data-theme>` and the
 * overrides live in styles/theme.css; canvas / WebGL code reads it with
 * `useTheme()`.
 *
 *  night    graphite background, purple brand (the original look)
 *  sunrise  off-white background, orange brand
 */
export type Theme = 'night' | 'sunrise'

export interface ThemeInfo {
  id: Theme
  name: string
  hint: string
  /** Brand hue (also used to recolor module icons that carry their own hue). */
  hue: number | null
}

export const THEMES: ThemeInfo[] = [
  { id: 'night', name: 'Noite', hint: 'Fundo escuro com detalhes em roxo', hue: null },
  { id: 'sunrise', name: 'Aurora', hint: 'Fundo claro com detalhes em laranja', hue: 22 },
]

const STORAGE_KEY = 'gapcore.theme'
const IDS = THEMES.map((t) => t.id)

let theme: Theme = 'night'
const listeners = new Set<() => void>()

function apply(t: Theme) {
  theme = t
  document.documentElement.dataset.theme = t
  listeners.forEach((l) => l())
}

export function initTheme() {
  let stored: string | null = null
  try {
    stored = localStorage.getItem(STORAGE_KEY)
  } catch {
    /* storage unavailable */
  }
  apply(IDS.includes(stored as Theme) ? (stored as Theme) : 'night')
}

export function setTheme(t: Theme) {
  try {
    localStorage.setItem(STORAGE_KEY, t)
  } catch {
    /* storage unavailable */
  }
  apply(t)
}

export const getTheme = () => theme

export function useTheme(): Theme {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => theme,
  )
}

/** A module's own hue, or the theme's single brand hue when the theme has one. */
export function useThemeHue(hue: number): number {
  const t = useTheme()
  return THEMES.find((x) => x.id === t)?.hue ?? hue
}
