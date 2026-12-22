import { useSyncExternalStore } from 'react'
import { api, ApiError, setUnauthorizedHandler } from './api'
import { onRecover, silence as silenceConnection } from './connection'

/**
 * Session store, backed by the GapCore API.
 *
 * The session itself lives in an HttpOnly cookie the browser JavaScript never
 * sees; this module only mirrors *who* is signed in, their company, role and
 * the modules that role may open. On load it asks `/api/auth/me`; until that
 * answers the session is `undefined` (checking).
 *
 * If the server stops accepting the cookie mid-use (expired, revoked, user
 * deactivated), any API call answering 401 sends the app back to the login
 * screen with a notice — see `expire()`.
 */
export type Role = 'admin' | 'manager' | 'seller'

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrador',
  manager: 'Gestor',
  seller: 'Vendedor',
}

export interface Session {
  id: string
  name: string
  email: string
  initials: string
  /** Profile photo URL (Google sign-in). */
  picture?: string
  provider: 'password' | 'google'
  role: Role
  company: { id: string; name: string }
  /** Module ids (`src/modules/<id>`) this user may open. */
  modules: string[]
  /** Local test user of `npm run dev` (see DEV_MODE): no backend, every module. */
  dev?: boolean
}

interface ApiUser {
  id: string
  name: string
  email: string
  picture?: string
  provider: Session['provider']
  role: Role
}

/** What login, Google, invite acceptance and /me all answer. */
export interface ApiSession {
  user: ApiUser
  company: Session['company']
  modules: string[]
}

/** `undefined` while checking, `null` when signed out. */
let session: Session | null | undefined = undefined
/** Why the user is on the login screen, when it was not their choice. */
let notice: string | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

function set(next: Session | null) {
  session = next
  if (next) notice = null
  emit()
}

export class AuthError extends Error {
  constructor(
    message: string,
    public field?: 'email' | 'password' | 'name' | 'confirm',
  ) {
    super(message)
  }
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim())

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

export function toSession({ user: u, company, modules }: ApiSession): Session {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    picture: u.picture,
    provider: u.provider,
    initials: initialsOf(u.name),
    role: u.role,
    company,
    modules,
  }
}

/** Maps API failures to messages the login form can show next to a field. */
export function toAuthError(err: unknown): AuthError {
  if (err instanceof AuthError) return err
  if (err instanceof ApiError) {
    const field = err.field === 'email' || err.field === 'password' || err.field === 'name' ? err.field : undefined
    return new AuthError(err.message, field)
  }
  return new AuthError('Não foi possível entrar. Tente novamente.')
}

/**
 * Checks the credentials with the API. On success the server has already set
 * the session cookie; call `startSession` to switch the UI over.
 */
export async function verifyCredentials(email: string, password: string, remember: boolean): Promise<Session> {
  if (!isEmail(email)) throw new AuthError('Digite um e-mail válido.', 'email')
  if (!password) throw new AuthError('Digite sua senha.', 'password')
  try {
    return toSession(await api<ApiSession>('/auth/login', { body: { email: email.trim(), password, remember } }))
  } catch (err) {
    throw toAuthError(err)
  }
}

let signedOut = false

/** Switches the UI to a session the server has already issued. */
export function startSession(next: Session) {
  signedOut = false
  set(next)
}

export async function signOut() {
  signedOut = true
  try {
    await api('/auth/logout', { method: 'POST' })
  } catch {
    // Signing out locally still matters when the API is unreachable.
  } finally {
    set(null)
  }
}

/** The server no longer accepts the session: back to login, saying why. */
function expire() {
  if (!session || session.dev) return
  notice = 'Sua sessão expirou. Entre novamente para continuar de onde parou.'
  set(null)
}
setUnauthorizedHandler(expire)

/**
 * Dev session: while developing, screens can be built without the backend by
 * starting signed in as a local test user (admin, every module). Choose with
 * `VITE_DEV_SESSION` in `.env.local` (see `.env.example`):
 *
 *   unset — the real login when the API answers; the test user when it is not running
 *   1     — always the test user, even with the API running
 *   0     — always the real login
 *
 * `import.meta.env.DEV` is false in `vite build`, so production always uses
 * the real login and this user never ships.
 */
const DEV_MODE: '0' | '1' | 'auto' = !import.meta.env.DEV
  ? '0'
  : import.meta.env.VITE_DEV_SESSION === '0' || import.meta.env.VITE_DEV_SESSION === '1'
    ? import.meta.env.VITE_DEV_SESSION
    : 'auto'

const DEV_SESSION: Session = {
  id: 'dev',
  name: 'Dev Local',
  email: 'dev@localhost',
  initials: 'DL',
  provider: 'password',
  role: 'admin',
  company: { id: 'dev', name: 'Dev Local' },
  modules: [],
  dev: true,
}

function startDevSession() {
  // No backend is expected here, so don't show the "API down" banner.
  silenceConnection()
  set(DEV_SESSION)
}

/**
 * Re-reads the session from the server. At startup it resolves who is signed
 * in; later it picks up role/module changes and notices expiry (401 → expire).
 */
async function refresh() {
  if (session?.dev) return
  if (session === undefined && DEV_MODE === '1') return startDevSession()
  try {
    set(toSession(await api<ApiSession>('/auth/me')))
  } catch (err) {
    const offline = err instanceof ApiError && err.code === 'offline'
    if (session === undefined && offline && DEV_MODE === 'auto') return startDevSession()
    // Unreachable API: keep what we have (the banner explains); at startup, show login.
    if (session === undefined || (err instanceof ApiError && err.status === 401)) set(null)
  }
}
refresh()

// Coming back to the tab is when an idle session has most likely expired.
let lastCheck = Date.now()
function recheck() {
  if (!session || document.visibilityState !== 'visible' || Date.now() - lastCheck < 30_000) return
  lastCheck = Date.now()
  void refresh()
}
document.addEventListener('visibilitychange', recheck)
window.addEventListener('focus', recheck)

// The API was down when the app opened: once it answers, try the cookie again.
onRecover(() => {
  if (session === null && !signedOut) void refresh()
})

export function useSession() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => session,
  )
}

/** The reason the login screen is showing, if the user did not choose it. */
export function useSessionNotice() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => notice,
  )
}

export const canViewTeam = (s: Session | null | undefined) => s?.role === 'admin' || s?.role === 'manager'
export const canManageTeam = (s: Session | null | undefined) => s?.role === 'admin'
