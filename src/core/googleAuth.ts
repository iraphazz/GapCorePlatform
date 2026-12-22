import { api } from './api'
import { AuthError, toAuthError, toSession, type ApiSession, type Session } from './auth'

/**
 * "Continuar com Google" via Google Identity Services, popup code flow.
 *
 * The browser only gets a one-time authorization code from Google's popup and
 * hands it to the API, which exchanges it with the client secret and verifies
 * the identity server-side. The client ID comes from the API
 * (`/api/auth/config`), so Google is configured in one place: the backend .env.
 */
const SCRIPT = 'https://accounts.google.com/gsi/client'

interface GoogleOAuth2 {
  initCodeClient(config: {
    client_id: string
    scope: string
    ux_mode: 'popup'
    hint?: string
    callback: (r: { code?: string; error?: string }) => void
    error_callback?: (e: { type: string }) => void
  }): { requestCode(): void }
}

declare global {
  interface Window {
    google?: { accounts: { oauth2: GoogleOAuth2 } }
  }
}

let ready: Promise<string | null> | null = null

function loadScript() {
  return new Promise<void>((resolve, reject) => {
    if (window.google?.accounts) return resolve()
    const s = document.createElement('script')
    s.src = SCRIPT
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new AuthError('Não foi possível carregar o Google. Verifique sua conexão.'))
    document.head.appendChild(s)
  })
}

/**
 * Asks the API whether Google is enabled and, if so, loads the GIS script.
 * Resolves to the client ID, or null when Google sign-in is off.
 * Call early (on screen mount) so the popup can open inside the click.
 */
export function prepareGoogle(): Promise<string | null> {
  ready ??= (async () => {
    const cfg = await api<{ google: { enabled: boolean; clientId?: string } }>('/auth/config')
    if (!cfg.google.enabled || !cfg.google.clientId) return null
    await loadScript()
    return cfg.google.clientId
  })().catch((err) => {
    ready = null
    throw err
  })
  return ready
}

export async function signInWithGoogle(remember: boolean): Promise<Session> {
  const clientId = await prepareGoogle().catch((err) => {
    throw toAuthError(err)
  })
  if (!clientId) throw new AuthError('Login com Google não está configurado no servidor.')

  const code = await new Promise<string>((resolve, reject) => {
    window.google!.accounts.oauth2
      .initCodeClient({
        client_id: clientId,
        scope: 'openid email profile',
        ux_mode: 'popup',
        callback: (r) => (r.code ? resolve(r.code) : reject(new AuthError('O Google recusou o acesso.'))),
        error_callback: (e) =>
          reject(
            new AuthError(
              e.type === 'popup_closed' ? 'Login com Google cancelado.' : 'Não foi possível abrir a janela do Google.',
            ),
          ),
      })
      .requestCode()
  })

  try {
    return toSession(await api<ApiSession>('/auth/google', { body: { code, remember } }))
  } catch (err) {
    throw toAuthError(err)
  }
}

/**
 * One-time authorization code for extra Google permissions (e.g. the CRM's
 * Google Agenda). The API exchanges it and keeps the refresh token.
 */
export async function requestGoogleCode(clientId: string, scope: string, hint?: string): Promise<string> {
  await loadScript()
  return new Promise<string>((resolve, reject) => {
    window.google!.accounts.oauth2
      .initCodeClient({
        client_id: clientId,
        scope,
        ux_mode: 'popup',
        hint,
        callback: (r) => (r.code ? resolve(r.code) : reject(new AuthError('O Google recusou o acesso.'))),
        error_callback: (e) =>
          reject(new AuthError(e.type === 'popup_closed' ? 'Você fechou a janela do Google antes de terminar.' : 'Não foi possível abrir a janela do Google. Libere pop-ups para este site.')),
      })
      .requestCode()
  })
}
