import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { ArrowLeft, Building2, LogOut, MailX, UserRound } from 'lucide-react'
import { api, ApiError } from '@/core/api'
import { AuthError, ROLE_LABEL, signOut, startSession, toAuthError, toSession, useSession, type ApiSession } from '@/core/auth'
import { prepareGoogle, signInWithGoogle } from '@/core/googleAuth'
import { navigate, useRouteParam } from '@/core/router'
import { previewInvite, type InvitePreview } from '@/core/team'
import { Glass } from '@/ui/Glass'
import { Logo } from '../Logo'
import { Field, GoogleLogo, PasswordField, SubmitButton, Toggle, type SubmitStatus } from '../login/controls'

const rise = (i: number) => ({
  initial: { opacity: 0, y: 24, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } },
  transition: { type: 'spring' as const, stiffness: 120, damping: 20, delay: 0.1 + i * 0.07 },
})

type Load = { state: 'loading' } | { state: 'invalid'; message: string } | { state: 'ready'; invite: InvitePreview }

/** `#/convite/<token>`: the invited person creates their access. */
export default function InviteView() {
  const token = useRouteParam()
  const session = useSession()
  const [load, setLoad] = useState<Load>({ state: 'loading' })

  useEffect(() => {
    let live = true
    setLoad({ state: 'loading' })
    previewInvite(token)
      .then((invite) => live && setLoad({ state: 'ready', invite }))
      .catch(
        (err) =>
          live &&
          setLoad({
            state: 'invalid',
            message:
              err instanceof ApiError && err.code !== 'offline'
                ? 'Este convite não é mais válido. Ele pode ter expirado, sido cancelado ou já usado. Peça um novo ao administrador.'
                : err instanceof Error
                  ? err.message
                  : 'Não foi possível abrir o convite.',
          }),
      )
    return () => {
      live = false
    }
  }, [token])

  return (
    <motion.div
      className="login"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04, filter: 'blur(12px)' }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <motion.header className="login__top" {...rise(0)}>
        <div className="login__brand">
          <Logo size={38} />
          <span>GapCore</span>
        </div>
      </motion.header>

      <main className="login__main login__main--single">
        <motion.div className="login__card-wrap" {...rise(1)}>
          <Glass as="section" className="login__card" strong radius={34} reach={420} refract={{ bezel: 30, strength: 42 }}>
            {load.state === 'loading' ? (
              <div className="invite__loading">
                <span className="spinner" aria-hidden /> Abrindo convite…
              </div>
            ) : load.state === 'invalid' ? (
              <Invalid message={load.message} />
            ) : session ? (
              <AlreadySignedIn name={session.name} email={session.email} invited={load.invite.email} />
            ) : (
              <AcceptForm token={token} invite={load.invite} />
            )}
          </Glass>
        </motion.div>
      </main>
      <span />
    </motion.div>
  )
}

function Invalid({ message }: { message: string }) {
  return (
    <div className="invite__state">
      <span className="invite__state-icon">
        <MailX size={22} />
      </span>
      <h1>Convite indisponível</h1>
      <p>{message}</p>
      <button className="glass-btn" onClick={() => navigate('home')}>
        <ArrowLeft size={15} /> Ir para o login
      </button>
    </div>
  )
}

function AlreadySignedIn({ name, email, invited }: { name: string; email: string; invited: string }) {
  return (
    <div className="invite__state">
      <span className="invite__state-icon">
        <UserRound size={22} />
      </span>
      <h1>Você já está conectado</h1>
      <p>
        Você entrou como <b>{name}</b> ({email}). Este convite é para <b>{invited}</b> — saia para criar esse acesso.
      </p>
      <div className="invite__actions">
        <button className="glass-btn" onClick={() => navigate('home')}>
          <ArrowLeft size={15} /> Voltar ao início
        </button>
        <button className="glass-btn glass-btn--primary" onClick={() => void signOut()}>
          <LogOut size={15} /> Sair e aceitar
        </button>
      </div>
    </div>
  )
}

function AcceptForm({ token, invite }: { token: string; invite: InvitePreview }) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [status, setStatus] = useState<SubmitStatus>('idle')
  const [error, setError] = useState<AuthError | null>(null)
  const [googleEnabled, setGoogleEnabled] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const card = useAnimationControls()

  useEffect(() => {
    prepareGoogle()
      .then((id) => setGoogleEnabled(!!id))
      .catch(() => setGoogleEnabled(false))
  }, [])

  function finish(payload: Parameters<typeof startSession>[0]) {
    setStatus('success')
    window.setTimeout(() => {
      navigate('home')
      startSession(payload)
    }, 650)
  }

  function fail(err: unknown) {
    setError(toAuthError(err))
    card.start({ x: [0, -10, 9, -6, 4, 0], transition: { duration: 0.45 } })
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (status !== 'idle' || googleBusy) return
    setError(null)
    if (password.length < 8) return fail(new AuthError('A senha precisa ter pelo menos 8 caracteres.', 'password'))
    setStatus('loading')
    try {
      const res = await api<ApiSession>(`/invites/${encodeURIComponent(token)}/accept`, {
        body: { name: name.trim(), password, remember },
      })
      finish(toSession(res))
    } catch (err) {
      setStatus('idle')
      fail(err)
    }
  }

  async function google() {
    if (status !== 'idle' || googleBusy) return
    setError(null)
    setGoogleBusy(true)
    try {
      // The API accepts the open invitation for the e-mail Google verifies.
      finish(await signInWithGoogle(remember))
    } catch (err) {
      fail(err)
    } finally {
      setGoogleBusy(false)
    }
  }

  return (
    <motion.div animate={card}>
      <div className="login__card-head">
        <h1>Criar seu acesso</h1>
        <p>
          Você foi convidado para a equipe <b>{invite.company}</b> como <b>{ROLE_LABEL[invite.role].toLowerCase()}</b>.
        </p>
      </div>
      <div className="invite__email">
        <Building2 size={15} /> {invite.email}
      </div>

      <form className="login__form" onSubmit={submit} noValidate>
        <Field
          icon={UserRound}
          label="Seu nome"
          autoComplete="name"
          placeholder="Como a equipe vai ver você"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            if (error?.field === 'name') setError(null)
          }}
          error={error?.field === 'name' ? error.message : undefined}
        />
        <PasswordField
          label="Crie uma senha"
          autoComplete="new-password"
          value={password}
          onChange={(v) => {
            setPassword(v)
            if (error?.field === 'password') setError(null)
          }}
          error={error?.field === 'password' ? error.message : undefined}
          placeholder="Pelo menos 8 caracteres"
        />
        <div className="login__row">
          <Toggle checked={remember} onChange={setRemember} label="Manter conectado" />
        </div>
        <AnimatePresence>
          {error && !error.field && (
            <motion.p className="login__alert" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              {error.message}
            </motion.p>
          )}
        </AnimatePresence>
        <SubmitButton status={status} idle="Criar acesso" busy="Criando…" />
        <p className="login__foot-note login__foot-note--tight">
          Ao criar seu acesso, você concorda com os <a href="#/termos">Termos de uso</a> e a{' '}
          <a href="#/privacidade">Política de privacidade</a>.
        </p>
      </form>

      {googleEnabled && (
        <>
          <div className="login__divider">
            <span>ou</span>
          </div>
          <div className="login__providers">
            <button type="button" className="glass-btn login__provider" onClick={google} disabled={googleBusy}>
              {googleBusy ? <span className="spinner" aria-hidden /> : <GoogleLogo />}
              Continuar com Google
            </button>
          </div>
          <p className="login__foot-note">Use a conta Google de {invite.email}.</p>
        </>
      )}
    </motion.div>
  )
}
