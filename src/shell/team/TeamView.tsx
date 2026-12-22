import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Check,
  Copy,
  Lock,
  Mail,
  MailCheck,
  RefreshCw,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  UsersRound,
  X,
} from 'lucide-react'
import { ApiError } from '@/core/api'
import { canManageTeam, initialsOf, ROLE_LABEL, useSession, type Role } from '@/core/auth'
import { ago, until } from '@/core/format'
import { getModule, useModules } from '@/core/modules/registry'
import { useShell } from '@/core/shell'
import {
  getModuleAccess,
  getTeam,
  inviteMember,
  resendInvite,
  revokeInvite,
  setModuleRoles,
  updateMember,
  type Invite,
  type Member,
  type ModuleAccess,
  type SentInvite,
} from '@/core/team'
import { EmptyState } from '@/ui/EmptyState'
import { Segmented } from '@/ui/Segmented'
import { GlassSelect } from '@/ui/GlassSelect'
import { Widget } from '@/ui/Widget'
import { Field, Toggle } from '../login/controls'

const ROLES: Role[] = ['admin', 'manager', 'seller']

const ROLE_HINT: Record<Role, string> = {
  admin: 'Tudo, inclusive a equipe e o acesso aos módulos.',
  manager: 'Acompanha a equipe e usa os módulos liberados para gestores.',
  seller: 'Usa os módulos liberados para vendedores.',
}

const rise = (i: number) => ({
  initial: { opacity: 0, y: 24, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } },
  transition: { type: 'spring' as const, stiffness: 120, damping: 20, delay: 0.1 + i * 0.07 },
})

const message = (err: unknown) => (err instanceof ApiError ? err.message : 'Algo deu errado. Tente novamente.')

type Tab = 'people' | 'modules'

/** Equipe: who is in the company, their roles, invitations and module access. */
export default function TeamView() {
  const session = useSession()
  const admin = canManageTeam(session)
  const [tab, setTab] = useState<Tab>('people')
  const [team, setTeam] = useState<{ members: Member[]; invites: Invite[] } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    setError(null)
    getTeam()
      .then(setTeam)
      .catch((err) => setError(message(err)))
  }, [])
  useEffect(load, [load])

  const active = team?.members.filter((m) => m.status === 'active').length ?? 0
  const pending = team?.invites.length ?? 0

  return (
    <div className="team">
      <header className="home__hero">
        <motion.div {...rise(0)}>
          <p className="home__date">{session?.company.name}</p>
          <h1 className="home__title">Equipe</h1>
          <p className="team__summary">
            {team
              ? `${active} ${active === 1 ? 'pessoa ativa' : 'pessoas ativas'}${pending ? ` · ${pending} ${pending === 1 ? 'convite pendente' : 'convites pendentes'}` : ''}`
              : 'Carregando…'}
          </p>
        </motion.div>
        {admin && (
          <motion.div className="home__controls" {...rise(1)}>
            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: 'people', label: 'Pessoas' },
                { value: 'modules', label: 'Módulos' },
              ]}
            />
          </motion.div>
        )}
      </header>

      {tab === 'modules' && admin ? (
        <motion.div {...rise(2)}>
          <ModulesPanel />
        </motion.div>
      ) : (
        <div className="team__grid">
          <div className="team__main">
            <motion.div {...rise(2)}>
              <Members team={team} error={error} onRetry={load} onChange={setTeam} />
            </motion.div>
            {!!team?.invites.length && (
              <motion.div {...rise(3)}>
                <Invites invites={team.invites} admin={admin} onChange={(invites) => setTeam({ ...team, invites })} />
              </motion.div>
            )}
          </div>
          <aside className="team__side">
            {admin && (
              <motion.div {...rise(3)}>
                <InviteForm
                  onSent={(s) =>
                    team && setTeam({ ...team, invites: [s.invite, ...team.invites.filter((i) => i.id !== s.invite.id)] })
                  }
                />
              </motion.div>
            )}
            <motion.div {...rise(4)}>
              <RolesGuide />
            </motion.div>
          </aside>
        </div>
      )}
    </div>
  )
}

/* ── People ────────────────────────────────────────────────────────────── */

function Members({
  team,
  error,
  onRetry,
  onChange,
}: {
  team: { members: Member[]; invites: Invite[] } | null
  error: string | null
  onRetry: () => void
  onChange: (t: { members: Member[]; invites: Invite[] }) => void
}) {
  const session = useSession()
  const admin = canManageTeam(session)
  const { toast } = useShell()
  const [busy, setBusy] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)

  useEffect(() => {
    if (!confirming) return
    const t = window.setTimeout(() => setConfirming(null), 4000)
    return () => window.clearTimeout(t)
  }, [confirming])

  async function change(m: Member, c: { role?: Role; status?: Member['status'] }) {
    if (!team) return
    setBusy(m.id)
    try {
      const updated = await updateMember(m.id, c)
      onChange({ ...team, members: team.members.map((x) => (x.id === m.id ? updated : x)) })
      toast(
        c.role
          ? `${m.name} agora é ${ROLE_LABEL[c.role].toLowerCase()}`
          : c.status === 'disabled'
            ? `${m.name} foi desativado(a) e desconectado(a)`
            : `${m.name} foi reativado(a)`,
        { tone: 'success' },
      )
    } catch (err) {
      toast(message(err))
    } finally {
      setBusy(null)
      setConfirming(null)
    }
  }

  return (
    <Widget title="Pessoas" subtitle="Quem tem acesso ao GapCore da sua empresa" radius={30} className="team__card">
      {error ? (
        <EmptyState
          icon={UsersRound}
          title="Não foi possível carregar a equipe"
          hint={error}
          action={
            <button className="glass-btn" onClick={onRetry}>
              <RefreshCw size={14} /> Tentar de novo
            </button>
          }
        />
      ) : !team ? (
        <EmptyState icon={UsersRound} loading />
      ) : (
        <ul className="team__list">
          {team.members.map((m) => {
            const self = m.id === session?.id
            const disabled = m.status === 'disabled'
            return (
              <li key={m.id} className={`member ${disabled ? 'is-disabled' : ''}`}>
                <span className="avatar avatar--sm member__avatar">
                  {m.picture ? <img src={m.picture} alt="" referrerPolicy="no-referrer" /> : initialsOf(m.name)}
                </span>
                <div className="member__who">
                  <b>
                    {m.name} {self && <span className="chip chip--brand">Você</span>}
                    {disabled && <span className="chip">Desativado</span>}
                  </b>
                  <small>
                    {m.email} · {m.lastLoginAt ? `último acesso ${ago(m.lastLoginAt)}` : 'nunca entrou'}
                  </small>
                </div>
                {admin && !self ? (
                  <GlassSelect
                    variant="chip"
                    className="team__gsel"
                    value={m.role}
                    disabled={busy === m.id || disabled}
                    aria-label={`Papel de ${m.name}`}
                    onChange={(v) => change(m, { role: v as Role })}
                    options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
                  />
                ) : (
                  <span className="chip member__role">{ROLE_LABEL[m.role]}</span>
                )}
                {admin && !self && (
                  <div className="member__actions">
                    {disabled ? (
                      <button className="glass-btn" disabled={busy === m.id} onClick={() => change(m, { status: 'active' })}>
                        <UserCheck size={14} /> Reativar
                      </button>
                    ) : confirming === m.id ? (
                      <button
                        className="glass-btn team__danger"
                        disabled={busy === m.id}
                        onClick={() => change(m, { status: 'disabled' })}
                      >
                        <UserX size={14} /> Confirmar
                      </button>
                    ) : (
                      <button
                        className="glass-btn"
                        disabled={busy === m.id}
                        onClick={() => setConfirming(m.id)}
                        title="Bloqueia o acesso e encerra as sessões abertas"
                      >
                        <UserX size={14} /> Desativar
                      </button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Widget>
  )
}

/* ── Invitations ───────────────────────────────────────────────────────── */

function Invites({ invites, admin, onChange }: { invites: Invite[]; admin: boolean; onChange: (i: Invite[]) => void }) {
  const { toast } = useShell()
  const [busy, setBusy] = useState<string | null>(null)
  const [sent, setSent] = useState<SentInvite | null>(null)

  async function resend(i: Invite) {
    setBusy(i.id)
    try {
      const s = await resendInvite(i.id)
      onChange(invites.map((x) => (x.id === i.id ? s.invite : x)))
      setSent(s)
      toast(s.emailSent ? `Convite reenviado para ${i.email}` : 'Novo link gerado — copie e envie', { tone: 'success' })
    } catch (err) {
      toast(message(err))
    } finally {
      setBusy(null)
    }
  }

  async function revoke(i: Invite) {
    setBusy(i.id)
    try {
      await revokeInvite(i.id)
      onChange(invites.filter((x) => x.id !== i.id))
      if (sent?.invite.id === i.id) setSent(null)
      toast(`Convite para ${i.email} cancelado`)
    } catch (err) {
      toast(message(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Widget title="Convites pendentes" subtitle="Ainda não criaram o acesso" radius={30} className="team__card">
      <ul className="team__list">
        {invites.map((i) => (
          <li key={i.id} className={`member ${i.expired ? 'is-disabled' : ''}`}>
            <span className="avatar avatar--sm member__avatar member__avatar--invite">
              <Mail size={15} />
            </span>
            <div className="member__who">
              <b>
                {i.email} {i.expired && <span className="chip chip--down">Expirado</span>}
              </b>
              <small>
                {ROLE_LABEL[i.role]}
                {i.invitedBy && ` · convidado por ${i.invitedBy}`} ·{' '}
                {i.expired ? `expirou ${ago(i.expiresAt)}` : `expira ${until(i.expiresAt)}`}
              </small>
            </div>
            {admin && (
              <div className="member__actions">
                <button className="glass-btn" disabled={busy === i.id} onClick={() => resend(i)}>
                  <Send size={14} /> Reenviar
                </button>
                <button
                  className="glass-btn glass-btn--icon"
                  disabled={busy === i.id}
                  onClick={() => revoke(i)}
                  aria-label={`Cancelar convite para ${i.email}`}
                  title="Cancelar convite"
                >
                  <X size={15} />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <AnimatePresence>{sent && <SentNote sent={sent} onClose={() => setSent(null)} />}</AnimatePresence>
    </Widget>
  )
}

function InviteForm({ onSent }: { onSent: (s: SentInvite) => void }) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('seller')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<SentInvite | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setError(null)
    setBusy(true)
    try {
      const s = await inviteMember(email.trim(), role)
      setSent(s)
      setEmail('')
      onSent(s)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Widget title="Convidar pessoa" subtitle="A pessoa recebe um link por e-mail para criar o acesso" radius={28} className="team__card">
      <form className="invite-form" onSubmit={submit} noValidate>
        <Field
          icon={Mail}
          label="E-mail"
          type="email"
          autoComplete="off"
          placeholder="nome@empresa.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setError(null)
          }}
          error={error ?? undefined}
        />
        <div className="field">
          <label>Papel</label>
          <Segmented value={role} onChange={setRole} options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} />
          <p className="invite-form__hint">{ROLE_HINT[role]}</p>
        </div>
        <button type="submit" className="glass-btn glass-btn--primary invite-form__submit" disabled={busy || !email.trim()}>
          {busy ? <span className="spinner" aria-hidden /> : <UserPlus size={16} />}
          {busy ? 'Enviando…' : 'Enviar convite'}
        </button>
      </form>
      <AnimatePresence>{sent && <SentNote sent={sent} onClose={() => setSent(null)} />}</AnimatePresence>
    </Widget>
  )
}

/** After sending: confirms the e-mail, or hands over the link when e-mail is off. */
function SentNote({ sent, onClose }: { sent: SentInvite; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sent.link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard blocked: the link stays selectable in the field.
    }
  }

  return (
    <motion.div
      className="sent"
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      role="status"
    >
      <div className="sent__head">
        <MailCheck size={16} />
        <p>
          {sent.emailSent ? (
            <>
              Convite enviado para <b>{sent.invite.email}</b>.
            </>
          ) : (
            <>
              O envio de e-mail não está configurado. Copie o link e envie para <b>{sent.invite.email}</b>.
            </>
          )}
        </p>
        <button className="sent__close" onClick={onClose} aria-label="Fechar">
          <X size={14} />
        </button>
      </div>
      <div className="sent__link">
        <input readOnly value={sent.link} onFocus={(e) => e.target.select()} aria-label="Link do convite" />
        <button className="glass-btn" onClick={copy} type="button">
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <small>Válido {until(sent.invite.expiresAt)}. Só funciona para {sent.invite.email}.</small>
    </motion.div>
  )
}

function RolesGuide() {
  return (
    <Widget title="Papéis" subtitle="O que cada pessoa pode fazer" radius={28} className="team__card">
      <ul className="roles">
        {ROLES.map((r) => (
          <li key={r}>
            <span className={`roles__icon roles__icon--${r}`}>
              <ShieldCheck size={14} />
            </span>
            <div>
              <b>{ROLE_LABEL[r]}</b>
              <small>{ROLE_HINT[r]}</small>
            </div>
          </li>
        ))}
      </ul>
    </Widget>
  )
}

/* ── Modules × roles ───────────────────────────────────────────────────── */

function ModulesPanel() {
  const { toast } = useShell()
  const all = useModules()
  const [access, setAccess] = useState<ModuleAccess[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    setError(null)
    getModuleAccess()
      .then(setAccess)
      .catch((err) => setError(message(err)))
  }, [])
  useEffect(load, [load])

  async function toggle(a: ModuleAccess, role: Role, on: boolean) {
    const roles = on ? [...a.roles, role] : a.roles.filter((r) => r !== role)
    const before = access
    setAccess((list) => list?.map((x) => (x.module === a.module ? { ...x, roles } : x)) ?? null)
    try {
      const saved = await setModuleRoles(a.module, roles)
      setAccess((list) => list?.map((x) => (x.module === saved.module ? saved : x)) ?? null)
    } catch (err) {
      setAccess(before)
      toast(message(err))
    }
  }

  const missing = all.filter((m) => access && !access.some((a) => a.module === m.id))

  return (
    <Widget
      title="Acesso aos módulos"
      subtitle="Escolha quais papéis veem cada módulo. Administradores sempre veem todos."
      radius={30}
      className="team__card"
    >
      {error ? (
        <EmptyState
          icon={Lock}
          title="Não foi possível carregar os módulos"
          hint={error}
          action={
            <button className="glass-btn" onClick={load}>
              <RefreshCw size={14} /> Tentar de novo
            </button>
          }
        />
      ) : !access ? (
        <EmptyState icon={Lock} loading />
      ) : (
        <ul className="modaccess">
          {access.map((a) => {
            const m = getModule(a.module)
            if (!m) return null
            return (
              <li key={a.module} style={{ ['--h' as string]: m.hue }}>
                <span className="modaccess__icon">
                  <m.icon size={18} strokeWidth={2} />
                </span>
                <div className="modaccess__who">
                  <b>{m.name}</b>
                  <small>{m.tagline}</small>
                </div>
                <div className="modaccess__roles">
                  {ROLES.map((r) => (
                    <span key={r} className={r === 'admin' ? 'is-locked' : ''} title={r === 'admin' ? 'Administradores sempre têm acesso' : undefined}>
                      <Toggle
                        label={ROLE_LABEL[r]}
                        checked={a.roles.includes(r)}
                        onChange={(on) => r !== 'admin' && toggle(a, r, on)}
                      />
                    </span>
                  ))}
                </div>
              </li>
            )
          })}
          {missing.map((m) => (
            <li key={m.id} className="is-off" style={{ ['--h' as string]: m.hue }}>
              <span className="modaccess__icon">
                <m.icon size={18} strokeWidth={2} />
              </span>
              <div className="modaccess__who">
                <b>{m.name}</b>
                <small>Não contratado pela sua empresa</small>
              </div>
              <span className="chip">Indisponível</span>
            </li>
          ))}
        </ul>
      )}
    </Widget>
  )
}
