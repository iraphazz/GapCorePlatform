import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { ArrowLeft, KeyRound, Mail } from 'lucide-react'
import { api, ApiError } from '@/core/api'
import { AuthError, startSession, toAuthError, toSession, type ApiSession } from '@/core/auth'
import { navigate, useRouteParam } from '@/core/router'
import { Glass } from '@/ui/Glass'
import { Logo } from '../Logo'
import { PasswordField, SubmitButton, Toggle, type SubmitStatus } from '../login/controls'

const rise = (i: number) => ({
  initial: { opacity: 0, y: 24, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } },
  transition: { type: 'spring' as const, stiffness: 120, damping: 20, delay: 0.1 + i * 0.07 },
})

type Load = { state: 'loading' } | { state: 'invalid'; message: string } | { state: 'ready'; email: string }

/** `#/redefinir-senha/<token>`: the link from the "Esqueci minha senha" e-mail. */
export default function ResetView() {
  const token = useRouteParam()
  const [load, setLoad] = useState<Load>({ state: 'loading' })

  useEffect(() => {
    let live = true
    setLoad({ state: 'loading' })
    api<{ email: string }>(`/auth/password/reset/${encodeURIComponent(token)}`)
      .then((r) => live && setLoad({ state: 'ready', email: r.email }))
      .catch(
        (err) =>
          live &&
          setLoad({
            state: 'invalid',
            message:
              err instanceof ApiError && err.code !== 'offline'
                ? 'Este link expirou ou já foi usado. Peça um novo em “Esqueci minha senha”, na tela de login.'
                : err instanceof Error
                  ? err.message
                  : 'Não foi possível abrir o link.',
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
                <span className="spinner" aria-hidden /> Abrindo link…
              </div>
            ) : load.state === 'invalid' ? (
              <div className="invite__state">
                <span className="invite__state-icon">
                  <KeyRound size={22} />
                </span>
                <h1>Link indisponível</h1>
                <p>{load.message}</p>
                <button className="glass-btn" onClick={() => navigate('home')}>
                  <ArrowLeft size={15} /> Ir para o login
                </button>
              </div>
            ) : (
              <ResetForm token={token} email={load.email} />
            )}
          </Glass>
        </motion.div>
      </main>
      <span />
    </motion.div>
  )
}

function ResetForm({ token, email }: { token: string; email: string }) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [remember, setRemember] = useState(true)
  const [status, setStatus] = useState<SubmitStatus>('idle')
  const [error, setError] = useState<AuthError | null>(null)
  const card = useAnimationControls()

  function fail(err: unknown) {
    setError(toAuthError(err))
    card.start({ x: [0, -10, 9, -6, 4, 0], transition: { duration: 0.45 } })
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (status !== 'idle') return
    setError(null)
    if (password.length < 8) return fail(new AuthError('A senha precisa ter pelo menos 8 caracteres.', 'password'))
    if (confirm !== password) return fail(new AuthError('As duas senhas não são iguais.', 'confirm'))
    setStatus('loading')
    try {
      const res = await api<ApiSession>(`/auth/password/reset/${encodeURIComponent(token)}`, { body: { password, remember } })
      setStatus('success')
      window.setTimeout(() => {
        navigate('home')
        startSession(toSession(res))
      }, 650)
    } catch (err) {
      setStatus('idle')
      fail(err)
    }
  }

  const confirmError = error?.field === 'confirm' ? error.message : undefined

  return (
    <motion.div animate={card}>
      <div className="login__card-head">
        <h1>Criar senha nova</h1>
        <p>Depois disso, você entra direto. Por segurança, saímos da sua conta nos outros aparelhos.</p>
      </div>
      <div className="invite__email">
        <Mail size={15} /> {email}
      </div>

      <form className="login__form" onSubmit={submit} noValidate>
        <PasswordField
          label="Senha nova"
          autoComplete="new-password"
          placeholder="Pelo menos 8 caracteres"
          value={password}
          onChange={(v) => {
            setPassword(v)
            if (error?.field === 'password') setError(null)
          }}
          error={error?.field === 'password' ? error.message : undefined}
        />
        <PasswordField
          label="Repita a senha"
          autoComplete="new-password"
          placeholder="A mesma senha"
          value={confirm}
          onChange={(v) => {
            setConfirm(v)
            if (confirmError) setError(null)
          }}
          error={confirmError}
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
        <SubmitButton status={status} idle="Salvar e entrar" busy="Salvando…" />
      </form>
    </motion.div>
  )
}
