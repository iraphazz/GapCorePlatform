import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { ArrowLeft, Clock, LifeBuoy, Mail, MailCheck } from 'lucide-react'
import { api } from '@/core/api'
import { AuthError, isEmail, startSession, toAuthError, useSessionNotice, verifyCredentials, type Session } from '@/core/auth'
import { prepareGoogle, signInWithGoogle } from '@/core/googleAuth'
import { useModules } from '@/core/modules/registry'
import { navigate } from '@/core/router'
import { useShell } from '@/core/shell'
import { Glass } from '@/ui/Glass'
import { Magnetic } from '@/ui/Magnetic'
import { Logo } from '../Logo'
import { Field, GoogleLogo, PasswordField, SubmitButton, Toggle, type SubmitStatus as Status } from './controls'

const rise = (i: number) => ({
  initial: { opacity: 0, y: 24, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } },
  transition: { type: 'spring' as const, stiffness: 120, damping: 20, delay: 0.1 + i * 0.07 },
})

/** Sign-in screen, in the same liquid glass language as the shell. */
export function LoginView() {
  const { toast } = useShell()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<{ field?: AuthError['field']; message: string } | null>(null)
  const card = useAnimationControls()
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null)
  const notice = useSessionNotice()
  // "Esqueci minha senha" swaps the card's content; the e-mail typed carries over.
  const [mode, setMode] = useState<'login' | 'forgot'>('login')

  // The Google popup must open inside the click, so config + script load up front.
  useEffect(() => {
    prepareGoogle()
      .then((id) => setGoogleEnabled(!!id))
      .catch(() => setGoogleEnabled(false))
  }, [])

  function finish(session: Session) {
    setStatus('success')
    // Let the success state land before the shell takes over.
    window.setTimeout(() => startSession(session), 650)
  }

  function fail(err: unknown) {
    const message = err instanceof AuthError ? err.message : 'Não foi possível entrar. Tente novamente.'
    const field = err instanceof AuthError ? err.field : undefined
    setError({ field, message })
    card.start({ x: [0, -10, 9, -6, 4, 0], transition: { duration: 0.45 } })
    if (field === 'email' || field === 'password') (field === 'email' ? emailRef : passwordRef).current?.focus()
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (status !== 'idle' || googleBusy) return
    setError(null)
    setStatus('loading')
    try {
      finish(await verifyCredentials(email, password, remember))
    } catch (err) {
      setStatus('idle')
      fail(err)
    }
  }

  async function google() {
    if (status !== 'idle' || googleBusy) return
    if (googleEnabled === false) {
      toast('Login com Google não está configurado no servidor (veja o README do backend)')
      return
    }
    setError(null)
    setGoogleBusy(true)
    try {
      finish(await signInWithGoogle(remember))
    } catch (err) {
      fail(err)
    } finally {
      setGoogleBusy(false)
    }
  }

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
        <Magnetic strength={0.25}>
          <button className="glass-btn" onClick={() => toast('Suporte: suporte@gapcore.com', { icon: LifeBuoy })}>
            <LifeBuoy size={15} /> Precisa de ajuda?
          </button>
        </Magnetic>
      </motion.header>

      <main className="login__main">
        <Hero />

        <motion.div className="login__card-wrap" {...rise(2)}>
          <motion.div animate={card}>
            <Glass
              as="section"
              className="login__card"
              strong
              radius={34}
              reach={420}
              refract={{ bezel: 30, strength: 42 }}
              aria-labelledby="login-title"
            >
              {mode === 'forgot' ? (
                <ForgotForm email={email} onEmail={setEmail} onBack={() => setMode('login')} />
              ) : (
              <>
              <div className="login__card-head">
                <h1 id="login-title">Entrar</h1>
                <p>Acesse sua conta para continuar.</p>
              </div>

              <AnimatePresence initial={false}>
                {notice && (
                  <motion.p
                    className="login__notice"
                    role="alert"
                    initial={{ opacity: 0, y: -6, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <Clock size={15} /> {notice}
                  </motion.p>
                )}
              </AnimatePresence>

              <form className="login__form" onSubmit={submit} noValidate>
                <Field
                  ref={emailRef}
                  icon={Mail}
                  label="E-mail"
                  type="email"
                  autoComplete="username"
                  inputMode="email"
                  placeholder="voce@empresa.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (error?.field === 'email') setError(null)
                  }}
                  error={error?.field === 'email' ? error.message : undefined}
                  autoFocus
                />
                <PasswordField
                  ref={passwordRef}
                  value={password}
                  onChange={(v) => {
                    setPassword(v)
                    if (error?.field === 'password') setError(null)
                  }}
                  error={error?.field === 'password' ? error.message : undefined}
                />

                <div className="login__row">
                  <Toggle checked={remember} onChange={setRemember} label="Manter conectado" />
                  <button type="button" className="login__link" onClick={() => (setError(null), setMode('forgot'))}>
                    Esqueci minha senha
                  </button>
                </div>

                <AnimatePresence>
                  {error && !error.field && (
                    <motion.p
                      className="login__alert"
                      role="alert"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                    >
                      {error.message}
                    </motion.p>
                  )}
                </AnimatePresence>

                <SubmitButton status={status} />
              </form>

              <div className="login__divider">
                <span>ou</span>
              </div>

              <div className="login__providers">
                <button type="button" className="glass-btn login__provider" onClick={google} disabled={googleBusy}>
                  {googleBusy ? <span className="spinner" aria-hidden /> : <GoogleLogo />}
                  Google
                </button>
              </div>

              <p className="login__foot-note">
                Ainda não tem acesso? <b>Fale com o administrador</b> da sua empresa.
              </p>
              </>
              )}
            </Glass>
          </motion.div>
        </motion.div>
      </main>

      <motion.footer className="login__footer" {...rise(5)}>
        <span>© {new Date().getFullYear()} GapCore</span>
        <span>·</span>
        <button className="login__link" onClick={() => navigate('privacidade')}>
          Privacidade
        </button>
        <span>·</span>
        <button className="login__link" onClick={() => navigate('termos')}>
          Termos
        </button>
      </motion.footer>
    </motion.div>
  )
}

/* ── Esqueci minha senha ───────────────────────────────────────────────── */

function ForgotForm({ email, onEmail, onBack }: { email: string; onEmail: (v: string) => void; onBack: () => void }) {
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<AuthError | null>(null)
  const [sent, setSent] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (status !== 'idle') return
    setError(null)
    if (!isEmail(email)) return setError(new AuthError('Digite um e-mail válido.', 'email'))
    setStatus('loading')
    try {
      await api('/auth/password/forgot', { body: { email: email.trim() } })
      setSent(true)
    } catch (err) {
      setError(toAuthError(err))
    } finally {
      setStatus('idle')
    }
  }

  if (sent) {
    return (
      <div className="invite__state">
        <span className="invite__state-icon">
          <MailCheck size={22} />
        </span>
        <h1>Confira seu e-mail</h1>
        <p>
          Se <b>{email.trim()}</b> tiver uma conta no GapCore, você vai receber um link para criar uma senha nova. Ele vale por 1
          hora. Não chegou? Olhe a caixa de spam.
        </p>
        <button className="glass-btn" onClick={onBack}>
          <ArrowLeft size={15} /> Voltar para o login
        </button>
      </div>
    )
  }

  return (
    <>
      <div className="login__card-head">
        <h1 id="login-title">Esqueci minha senha</h1>
        <p>Digite o e-mail da sua conta. Mandamos um link para você criar uma senha nova.</p>
      </div>
      <form className="login__form" onSubmit={submit} noValidate>
        <Field
          icon={Mail}
          label="E-mail"
          type="email"
          autoComplete="username"
          inputMode="email"
          placeholder="voce@empresa.com"
          value={email}
          onChange={(e) => {
            onEmail(e.target.value)
            setError(null)
          }}
          error={error?.field === 'email' ? error.message : undefined}
          autoFocus
        />
        {error && !error.field && (
          <p className="login__alert" role="alert">
            {error.message}
          </p>
        )}
        <SubmitButton status={status} idle="Enviar link" busy="Enviando…" />
      </form>
      <button type="button" className="glass-btn login__back" onClick={onBack}>
        <ArrowLeft size={15} /> Voltar para o login
      </button>
    </>
  )
}

/* ── Hero: live preview of the modules behind the door ─────────────────── */

function Hero() {
  const modules = useModules()

  return (
    <section className="login__hero" aria-hidden>
      <motion.span className="chip chip--brand" {...rise(1)}>
        <span className="pulse-dot" /> {modules.length} módulos conectados
      </motion.span>
      <motion.h2 {...rise(2)}>
        Sua operação comercial, <em>em um só lugar.</em>
      </motion.h2>
      <motion.p {...rise(3)}>
        CRM, WhatsApp e agenda da sua equipe conectados — com dados ao vivo, do primeiro contato ao
        negócio fechado.
      </motion.p>

      <div className="login__floats">
        {modules.slice(0, 3).map((m, i) => (
          <motion.div
            key={m.id}
            className={`login__float login__float--${i}`}
            initial={{ opacity: 0, y: 40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 110, damping: 16, delay: 0.45 + i * 0.12 }}
          >
            <Glass className="login__mini" radius={22} tilt={10} reach={240} hue={m.hue} style={{ ['--h' as string]: m.hue }}>
              <span className="login__mini-icon">
                <m.icon size={18} strokeWidth={2} />
              </span>
              <div>
                <b>{m.name}</b>
                <small>{m.tagline}</small>
              </div>
            </Glass>
          </motion.div>
        ))}
      </div>
    </section>
  )
}
