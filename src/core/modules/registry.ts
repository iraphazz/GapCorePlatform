import { useSyncExternalStore } from 'react'
import type { GapModule } from './types'

/**
 * Module registry.
 * Built-in modules are discovered at build time (see `discover()`); external
 * extensions can also be added at runtime with `registerModule` — e.g. after
 * fetching a remote manifest — and every subscribed view updates instantly.
 */
let modules: GapModule[] = []
const listeners = new Set<() => void>()

const emit = () => listeners.forEach((l) => l())

export function registerModule(mod: GapModule) {
  if (modules.some((m) => m.id === mod.id)) {
    console.warn(`[gapcore] module "${mod.id}" is already registered — replacing it.`)
  }
  modules = [...modules.filter((m) => m.id !== mod.id), mod].sort((a, b) => a.order - b.order)
  emit()
  return () => unregisterModule(mod.id)
}

export function unregisterModule(id: string) {
  modules = modules.filter((m) => m.id !== id)
  emit()
}

export function getModules() {
  return modules
}

export function getModule(id: string) {
  return modules.find((m) => m.id === id)
}

export function useModules() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => modules,
  )
}

/** Auto-registers every `src/modules/<id>/manifest.ts(x)`. */
export function discover() {
  const found = import.meta.glob<{ default: GapModule }>('/src/modules/*/manifest.{ts,tsx}', {
    eager: true,
  })
  // Modules still being built ("soon") stay out of a paying customer's way;
  // VITE_SHOW_SOON=1 shows them while developing.
  const showSoon = import.meta.env.VITE_SHOW_SOON === '1'
  Object.values(found)
    .filter((m) => showSoon || m.default.status !== 'soon')
    .forEach((m) => registerModule(m.default))
}
