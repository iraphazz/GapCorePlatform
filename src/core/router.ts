import { useSyncExternalStore } from 'react'

/** Minimal hash router: `#/crm` → "crm". Home is "home". `#/convite/abc` → "convite" + param "abc". */
const segments = () => window.location.hash.replace(/^#\/?/, '').split('/')
const read = () => segments()[0] || 'home'
const readParam = () => decodeURIComponent(segments()[1] ?? '')

export function navigate(id: string) {
  const next = id === 'home' ? '#/' : `#/${id}`
  if (window.location.hash !== next) window.location.hash = next
}

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute() {
  return useSyncExternalStore(subscribe, read)
}

/** The segment after the route, e.g. the invitation token. */
export function useRouteParam() {
  return useSyncExternalStore(subscribe, readParam)
}
