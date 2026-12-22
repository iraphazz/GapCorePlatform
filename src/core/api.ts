import { probe, reportDown, reportUp } from './connection'

/**
 * Thin client for the GapCore API (GapCorePlatformBackend).
 *
 * Same-origin calls under `/api` — in development Vite proxies them to the Go
 * server (vite.config.ts), in production a reverse proxy does — so the session
 * cookie stays first-party, HttpOnly and SameSite.
 *
 * Every call also feeds two app-wide signals: the connection banner (API
 * unreachable → `connection.ts`) and session expiry (a 401 `unauthorized` →
 * the handler `auth.ts` registers, which returns to the login screen).
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public field?: string,
  ) {
    super(message)
  }
}

const OFFLINE = 'Não foi possível conectar ao servidor. Verifique se a API está rodando.'

let onUnauthorized: (() => void) | null = null

/** Called when the server says the session cookie is no longer valid. */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      credentials: 'same-origin',
      headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    })
  } catch {
    reportDown()
    throw new ApiError(0, 'offline', OFFLINE)
  }

  if (res.status === 204) {
    reportUp()
    return undefined as T
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const e = data?.error
    // A proxy with nothing behind it answers 502/504 without our JSON shape.
    if (!e) {
      if (res.status >= 500) {
        reportDown()
        throw new ApiError(res.status, 'offline', OFFLINE)
      }
      throw new ApiError(res.status, 'unexpected', 'Resposta inesperada do servidor.')
    }
    reportUp()
    // Our own 5xx: maybe the database is down — the probe tells the banner.
    if (res.status >= 500) void probe()
    // `unauthorized` is the missing/expired session; wrong passwords use other codes.
    if (res.status === 401 && e.code === 'unauthorized') onUnauthorized?.()
    throw new ApiError(res.status, e.code, e.message, e.field)
  }
  reportUp()
  return data as T
}
