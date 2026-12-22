import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react'
import { AlertCircle, Bell, CalendarPlus, Check, ChevronDown, Loader2, MessageCircle, Pencil, Plus, Shuffle, Trash2, Zap, type LucideIcon } from 'lucide-react'
import { ago } from '@/core/format'
import { useShell } from '@/core/shell'
import { Toggle } from '@/shell/login/controls'
import {
  automations as api,
  TASK_KIND_LABEL,
  type Automation,
  type AutomationAction,
  type AutomationRun,
  type AutomationTrigger,
  type Bootstrap,
  type TaskKind,
} from './api'
import { errMessage, Input, Modal, Select, TextArea } from './ui'

/* ── Textos ────────────────────────────────────────────────────────────── */

const DUE: { value: number; label: string }[] = [
  { value: 0, label: 'Na hora' },
  { value: 30, label: 'Em 30 minutos' },
  { value: 60, label: 'Em 1 hora' },
  { value: 120, label: 'Em 2 horas' },
  { value: 1440, label: 'Em 1 dia' },
  { value: 2880, label: 'Em 2 dias' },
  { value: 4320, label: 'Em 3 dias' },
  { value: 10080, label: 'Em 1 semana' },
]
const dueLabel = (m = 0) => DUE.find((d) => d.value === m)?.label.toLowerCase() ?? `em ${m} minutos`

function stageName(boot: Bootstrap, id?: string) {
  for (const p of boot.pipelines) {
    const s = p.stages.find((x) => x.id === id)
    if (s) return boot.pipelines.length > 1 ? `${p.name} · ${s.name}` : s.name
  }
  return 'uma etapa que não existe mais'
}
const personName = (boot: Bootstrap, id?: string) => boot.users.find((u) => u.id === id)?.name ?? 'alguém que saiu da equipe'

export function triggerText(t: AutomationTrigger, boot: Bootstrap) {
  switch (t.type) {
    case 'stage_entered':
      return `a negociação entrar em “${stageName(boot, t.stageId)}”`
    case 'deal_created':
      return t.by === 'integration' ? 'chegar um lead novo (site, WhatsApp, formulário…)' : t.by === 'person' ? 'alguém da equipe criar uma negociação' : 'uma negociação for criada'
    case 'deal_stale':
      return `a negociação ficar parada ${t.days} ${t.days === 1 ? 'dia' : 'dias'}${t.stageId ? ` em “${stageName(boot, t.stageId)}”` : ' na mesma etapa'}`
    case 'deal_won':
      return 'a venda for ganha'
    case 'deal_lost':
      return 'a venda for perdida'
  }
}

export function actionText(a: AutomationAction, boot: Bootstrap) {
  switch (a.type) {
    case 'create_task':
      return `criar a tarefa ${TASK_KIND_LABEL[a.kind ?? 'task']} “${a.title}” para ${a.owner === 'deal_owner' || !a.owner ? 'o responsável' : personName(boot, a.owner)}, ${dueLabel(a.dueInMinutes)}`
    case 'send_whatsapp':
      return `mandar no WhatsApp: “${a.text}”`
    case 'assign':
      return a.mode === 'fixed'
        ? `passar a negociação para ${personName(boot, a.userId)}`
        : `distribuir em rodízio entre ${a.userIds?.length ? a.userIds.map((id) => personName(boot, id).split(' ')[0]).join(', ') : 'todos os vendedores'}`
    case 'notify':
      return `avisar no sino ${a.to === 'managers' ? 'os gestores' : a.to === 'deal_owner' || !a.to ? 'o responsável' : personName(boot, a.to)}: “${a.text}”`
  }
}

const ACTION_ICON: Record<AutomationAction['type'], LucideIcon> = { create_task: CalendarPlus, send_whatsapp: MessageCircle, assign: Shuffle, notify: Bell }

/* ── Modelos prontos ───────────────────────────────────────────────────── */

interface Template {
  key: string
  name: string
  hint: string
  trigger: AutomationTrigger
  action: AutomationAction
  needsWhatsApp?: boolean
}

function templates(boot: Bootstrap): Template[] {
  const stages = boot.pipelines[0]?.stages ?? []
  const proposal = stages.find((s) => /proposta|orçamento|orcamento/i.test(s.name))
  const list: Template[] = [
    {
      key: 'lead_call',
      name: 'Lead novo → ligar em 1 hora',
      hint: 'Todo lead que chega sozinho ganha uma ligação agendada para o responsável.',
      trigger: { type: 'deal_created', by: 'integration' },
      action: { type: 'create_task', kind: 'call', title: 'Ligar para {{nome}}', dueInMinutes: 60, owner: 'deal_owner' },
    },
    {
      key: 'lead_round_robin',
      name: 'Lead novo → distribuir entre os vendedores',
      hint: 'Os leads que chegam sozinhos vão para um vendedor de cada vez.',
      trigger: { type: 'deal_created', by: 'integration' },
      action: { type: 'assign', mode: 'round_robin', userIds: [] },
    },
    {
      key: 'won_thanks',
      name: 'Venda ganha → mensagem de agradecimento',
      hint: 'O cliente recebe um obrigado no WhatsApp assim que a venda é marcada.',
      trigger: { type: 'deal_won' },
      action: { type: 'send_whatsapp', text: 'Olá, {{nome}}! Muito obrigado pela confiança. Qualquer dúvida, é só chamar por aqui. 😊' },
      needsWhatsApp: true,
    },
    {
      key: 'lost_notify',
      name: 'Venda perdida → avisar os gestores',
      hint: 'Os gestores ficam sabendo na hora para entender o que houve.',
      trigger: { type: 'deal_lost' },
      action: { type: 'notify', text: 'Perdemos {{negociacao}}', to: 'managers' },
    },
  ]
  if (proposal)
    list.splice(1, 0, {
      key: 'proposal_followup',
      name: 'Proposta enviada há 3 dias → lembrar de cobrar',
      hint: `Negociação parada 3 dias em “${proposal.name}” vira uma tarefa de cobrar o cliente.`,
      trigger: { type: 'deal_stale', days: 3, stageId: proposal.id },
      action: { type: 'create_task', kind: 'whatsapp', title: 'Cobrar retorno da proposta de {{nome}}', dueInMinutes: 0, owner: 'deal_owner' },
    })
  return list
}

/* ── Tela ──────────────────────────────────────────────────────────────── */

/** Configurações → Automações: "Quando… então…", only for admins and managers. */
export function AutomationsSettings({ boot }: { boot: Bootstrap }) {
  const { toast } = useShell()
  const [list, setList] = useState<Automation[] | null>(null)
  const [editing, setEditing] = useState<Automation | 'new' | null>(null)
  const [busy, setBusy] = useState('')
  const [removing, setRemoving] = useState<Automation | null>(null)

  const load = useCallback(() => {
    api
      .list()
      .then(setList)
      .catch((err) => toast(errMessage(err)))
  }, [toast])
  useEffect(load, [load])

  const ready = useMemo(() => templates(boot), [boot])
  // Ready-made rules already added, and whether they are on.
  const used = new Map(list?.filter((a) => a.trigger.template).map((a) => [a.trigger.template!, a.active]))

  const turnOn = async (t: Template) => {
    setBusy(t.key)
    try {
      await api.create({ name: t.name, trigger: { ...t.trigger, template: t.key }, action: t.action })
      toast(`“${t.name}” ligada`, { tone: 'success', icon: Zap })
      load()
    } catch (err) {
      toast(errMessage(err))
    } finally {
      setBusy('')
    }
  }

  const toggle = async (a: Automation, active: boolean) => {
    setList((l) => l?.map((x) => (x.id === a.id ? { ...x, active } : x)) ?? null)
    try {
      await api.update(a.id, { active })
      toast(active ? 'Automação ligada' : 'Automação desligada', { tone: active ? 'success' : undefined })
    } catch (err) {
      toast(errMessage(err))
      load()
    }
  }

  const remove = async (a: Automation) => {
    setRemoving(null)
    try {
      await api.remove(a.id)
      setList((l) => l?.filter((x) => x.id !== a.id) ?? null)
      toast('Automação excluída', { icon: Trash2 })
    } catch (err) {
      toast(errMessage(err))
    }
  }

  return (
    <div className="crm-rules">
      <p className="crm-muted crm-rules__intro">
        O CRM faz sozinho o que você faria no automático. Cada automação é um <b>quando… então…</b>: quando algo acontece com uma negociação, o CRM age. Ele roda uma
        vez por negociação, e tudo o que faz aparece no histórico dela.
      </p>

      <section className="crm-rules__sec">
        <h4 className="crm-sec__title">
          <Zap size={14} /> Modelos prontos
        </h4>
        <div className="crm-rules__templates">
          {ready.map((t) => {
            const added = used.has(t.key)
            const on = used.get(t.key)
            const Icon = ACTION_ICON[t.action.type]
            return (
              <div key={t.key} className="crm-rules__template">
                <span className="crm-rules__icon" style={{ '--h': t.action.type === 'send_whatsapp' ? 145 : t.action.type === 'assign' ? 210 : t.action.type === 'notify' ? 38 : 266 } as CSSProperties}>
                  <Icon size={16} />
                </span>
                <div>
                  <b>{t.name}</b>
                  <small>{t.needsWhatsApp && !boot.whatsapp ? 'Precisa do WhatsApp conectado em Integrações.' : t.hint}</small>
                </div>
                {added ? (
                  <span className={`crm-rules__on ${on ? '' : 'is-off'}`}>{on ? <><Check size={13} /> Ligada</> : 'Desligada'}</span>
                ) : (
                  <button className="glass-btn" onClick={() => turnOn(t)} disabled={!!busy || (t.needsWhatsApp && !boot.whatsapp)}>
                    {busy === t.key ? <Loader2 size={14} className="crm-spin" /> : <Zap size={14} />} Ligar
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section className="crm-rules__sec">
        <h4 className="crm-sec__title">
          Suas automações
          <span className="crm-grow" />
          <button className="glass-btn glass-btn--primary" onClick={() => setEditing('new')}>
            <Plus size={14} /> Nova automação
          </button>
        </h4>
        {list === null && <Loader2 size={16} className="crm-spin" />}
        {list?.length === 0 && <p className="crm-muted">Nenhuma automação ainda. Ligue um modelo pronto ou crie a sua.</p>}
        <div className="crm-rules__list">
          {list?.map((a) => (
            <AutomationCard key={a.id} a={a} boot={boot} onToggle={(v) => toggle(a, v)} onEdit={() => setEditing(a)} onDelete={() => setRemoving(a)} />
          ))}
        </div>
      </section>

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Excluir automação?"
        subtitle={removing ? `“${removing.name}” para de rodar. O que ela já fez continua no CRM.` : ''}
        footer={
          <>
            <button className="glass-btn" onClick={() => setRemoving(null)}>
              Cancelar
            </button>
            <button className="glass-btn crm-btn-danger" onClick={() => removing && remove(removing)}>
              <Trash2 size={14} /> Excluir
            </button>
          </>
        }
      >
        <p className="crm-muted">Se quiser só dar uma pausa, desligue em vez de excluir.</p>
      </Modal>

      <AutomationDialog
        open={!!editing}
        boot={boot}
        automation={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null)
          load()
        }}
      />
    </div>
  )
}

function AutomationCard({ a, boot, onToggle, onEdit, onDelete }: { a: Automation; boot: Bootstrap; onToggle: (v: boolean) => void; onEdit: () => void; onDelete: () => void }) {
  const [runs, setRuns] = useState<AutomationRun[] | null>(null)
  const [open, setOpen] = useState(false)
  const Icon = ACTION_ICON[a.action.type]
  const showRuns = () => {
    setOpen((o) => !o)
    if (!open)
      api
        .runs(a.id)
        .then(setRuns)
        .catch(() => setRuns([]))
  }
  return (
    <article className={`crm-rules__card ${a.active ? '' : 'is-off'}`}>
      <header>
        <Icon size={16} />
        <b>{a.name}</b>
        <span className="crm-grow" />
        <Toggle checked={a.active} onChange={onToggle} label={a.active ? 'Ligada' : 'Desligada'} />
      </header>
      <p className="crm-rules__rule">
        <span>Quando</span> {triggerText(a.trigger, boot)}, <span>então</span> {actionText(a.action, boot)}.
      </p>
      {a.lastError && (
        <p className="crm-rules__error">
          <AlertCircle size={13} /> {a.lastError}
        </p>
      )}
      <footer>
        <small className="crm-muted">
          {a.runs + a.failures === 0
            ? 'Ainda não rodou.'
            : `Rodou ${a.runs} ${a.runs === 1 ? 'vez' : 'vezes'}${a.failures ? ` · ${a.failures} com problema` : ''}${a.lastRunAt ? ` · última ${ago(a.lastRunAt)}` : ''}`}
        </small>
        <span className="crm-grow" />
        <button className="crm-link" onClick={showRuns} aria-expanded={open}>
          Execuções <ChevronDown size={12} className={open ? 'is-flipped' : ''} />
        </button>
        <button className="glass-btn glass-btn--icon" onClick={onEdit} aria-label={`Editar ${a.name}`} title="Editar">
          <Pencil size={13} />
        </button>
        <button className="glass-btn glass-btn--icon" onClick={onDelete} aria-label={`Excluir ${a.name}`} title="Excluir">
          <Trash2 size={13} />
        </button>
      </footer>
      {open && (
        <ol className="crm-rules__runs">
          {runs === null && <Loader2 size={14} className="crm-spin" />}
          {runs?.length === 0 && <li className="crm-muted">Nenhuma execução ainda.</li>}
          {runs?.map((r) => (
            <li key={r.id} className={`is-${r.status}`}>
              <span>{r.status === 'ok' ? 'Feito' : r.status === 'failed' ? 'Não funcionou' : r.status === 'skipped' ? 'Pulada' : 'Na fila'}</span>
              <b>{r.deal?.name ?? 'Negociação excluída'}</b>
              {r.error && <small>{r.error}</small>}
              <time>{ago(r.finishedAt ?? r.createdAt)}</time>
            </li>
          ))}
        </ol>
      )}
    </article>
  )
}

/* ── Criar e editar ────────────────────────────────────────────────────── */

const blankAction = (type: AutomationAction['type']): AutomationAction =>
  type === 'create_task'
    ? { type, kind: 'call', title: '', dueInMinutes: 60, owner: 'deal_owner' }
    : type === 'assign'
      ? { type, mode: 'round_robin', userIds: [] }
      : type === 'notify'
        ? { type, text: '', to: 'deal_owner' }
        : { type, text: '' }

function AutomationDialog({ open, boot, automation, onClose, onSaved }: { open: boolean; boot: Bootstrap; automation: Automation | null; onClose: () => void; onSaved: () => void }) {
  const { toast } = useShell()
  const [name, setName] = useState('')
  const [trigger, setTrigger] = useState<AutomationTrigger>({ type: 'deal_created', by: 'integration' })
  const [action, setAction] = useState<AutomationAction>(blankAction('create_task'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setError('')
    setName(automation?.name ?? '')
    setTrigger(automation?.trigger ?? { type: 'deal_created', by: 'integration' })
    setAction(automation?.action ?? blankAction('create_task'))
  }, [open, automation])

  const stageOptions = boot.pipelines.flatMap((p) => p.stages.map((s) => ({ value: s.id, label: boot.pipelines.length > 1 ? `${p.name} · ${s.name}` : s.name })))
  const people = boot.users.map((u) => ({ value: u.id, label: u.id === boot.me ? `${u.name} (eu)` : u.name }))
  const setT = (p: Partial<AutomationTrigger>) => setTrigger((t) => ({ ...t, ...p }))
  const setA = (p: Partial<AutomationAction>) => setAction((a) => ({ ...a, ...p }))

  const save = async () => {
    setBusy(true)
    setError('')
    const body = { name: name.trim() || `Quando ${triggerText(trigger, boot)}`.slice(0, 80), trigger, action }
    try {
      if (automation) await api.update(automation.id, body)
      else await api.create(body)
      toast(automation ? 'Automação salva' : 'Automação criada e ligada', { tone: 'success', icon: Zap })
      onSaved()
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const vars = (
    <p className="crm-field__hint">
      Use <code>{'{{nome}}'}</code> para o primeiro nome do cliente e <code>{'{{negociacao}}'}</code> para o nome da negociação.
    </p>
  )

  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropCloses={false}
      title={automation ? 'Editar automação' : 'Nova automação'}
      subtitle="Quando algo acontecer com uma negociação, o CRM faz por você."
      footer={
        <>
          <button className="glass-btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="glass-btn glass-btn--primary" onClick={save} disabled={busy}>
            {busy ? <Loader2 size={14} className="crm-spin" /> : <Check size={14} />} Salvar
          </button>
        </>
      }
    >
      <div className="crm-rules__form">
        <Input label="Nome" value={name} onChange={setName} placeholder="Ex.: Lead novo → ligar" maxLength={80} />

        <fieldset className="crm-rules__part">
          <legend>Quando</legend>
          <Select
            label="O que acontece"
            empty={null}
            value={trigger.type}
            onChange={(v) => setTrigger({ type: v as AutomationTrigger['type'], ...(v === 'deal_created' ? { by: 'integration' } : v === 'deal_stale' ? { days: 3 } : {}) })}
            options={[
              { value: 'deal_created', label: 'Uma negociação é criada' },
              { value: 'stage_entered', label: 'A negociação entra numa etapa' },
              { value: 'deal_stale', label: 'A negociação fica parada' },
              { value: 'deal_won', label: 'A venda é ganha' },
              { value: 'deal_lost', label: 'A venda é perdida' },
            ]}
          />
          {trigger.type === 'deal_created' && (
            <Select
              label="Criada por"
              empty={null}
              value={trigger.by ?? 'any'}
              onChange={(v) => setT({ by: v as AutomationTrigger['by'] })}
              options={[
                { value: 'integration', label: 'Lead que chegou sozinho (site, WhatsApp, formulário…)' },
                { value: 'person', label: 'Alguém da equipe' },
                { value: 'any', label: 'Qualquer um' },
              ]}
            />
          )}
          {trigger.type === 'stage_entered' && <Select label="Etapa" empty={null} value={trigger.stageId ?? ''} onChange={(v) => setT({ stageId: v })} options={[{ value: '', label: 'Escolher…' }, ...stageOptions]} />}
          {trigger.type === 'deal_stale' && (
            <>
              <Input
                label="Parada há quantos dias"
                inputMode="numeric"
                value={String(trigger.days ?? '')}
                onChange={(v) => setT({ days: Math.min(365, Number(v.replace(/\D/g, '')) || 0) })}
                hint="Conta desde a última vez que mudou de etapa."
              />
              <Select label="Em qual etapa" empty="Em qualquer etapa" value={trigger.stageId ?? ''} onChange={(v) => setT({ stageId: v || undefined })} options={stageOptions} />
            </>
          )}
        </fieldset>

        <fieldset className="crm-rules__part">
          <legend>Então</legend>
          <Select
            label="O que o CRM faz"
            empty={null}
            value={action.type}
            onChange={(v) => setAction(blankAction(v as AutomationAction['type']))}
            options={[
              { value: 'create_task', label: 'Cria uma tarefa' },
              { value: 'send_whatsapp', label: 'Manda uma mensagem no WhatsApp' },
              { value: 'assign', label: 'Escolhe o responsável' },
              { value: 'notify', label: 'Avisa no sino' },
            ]}
          />
          {action.type === 'create_task' && (
            <>
              <Select
                label="Tipo"
                empty={null}
                value={action.kind ?? 'call'}
                onChange={(v) => setA({ kind: v as TaskKind })}
                options={(Object.keys(TASK_KIND_LABEL) as TaskKind[]).map((k) => ({ value: k, label: TASK_KIND_LABEL[k] }))}
              />
              <Input label="Título da tarefa" value={action.title ?? ''} onChange={(v) => setA({ title: v })} placeholder="Ex.: Ligar para {{nome}}" maxLength={200} hint={vars} />
              <Select label="Para quando" empty={null} value={String(action.dueInMinutes ?? 0)} onChange={(v) => setA({ dueInMinutes: Number(v) })} options={DUE.map((d) => ({ value: String(d.value), label: d.label }))} />
              <Select label="Para quem" empty={null} value={action.owner ?? 'deal_owner'} onChange={(v) => setA({ owner: v })} options={[{ value: 'deal_owner', label: 'O responsável pela negociação' }, ...people]} />
            </>
          )}
          {action.type === 'send_whatsapp' && (
            <>
              <TextArea label="Mensagem" value={action.text ?? ''} onChange={(v) => setA({ text: v })} placeholder="Olá, {{nome}}! …" rows={4} />
              {vars}
              <p className="crm-field__hint">
                {boot.whatsapp
                  ? 'Vai pelo WhatsApp conectado da empresa. Na API oficial da Meta, mensagens fora da janela de 24 horas só passam com modelo aprovado; se falhar, você é avisado no sino.'
                  : 'Conecte o WhatsApp em Integrações para essa mensagem sair.'}
              </p>
            </>
          )}
          {action.type === 'assign' && (
            <>
              <Select
                label="Como"
                empty={null}
                value={action.mode ?? 'round_robin'}
                onChange={(v) => setA(v === 'fixed' ? { mode: 'fixed', userId: boot.users[0]?.id, userIds: undefined } : { mode: 'round_robin', userId: undefined, userIds: [] })}
                options={[
                  { value: 'round_robin', label: 'Rodízio: um de cada vez' },
                  { value: 'fixed', label: 'Sempre a mesma pessoa' },
                ]}
              />
              {action.mode === 'fixed' ? (
                <Select label="Pessoa" empty={null} value={action.userId ?? ''} onChange={(v) => setA({ userId: v })} options={people} />
              ) : (
                <div className="crm-field">
                  <span className="crm-field__label">Entre quem</span>
                  <div className="crm-chips">
                    {people.map((p) => {
                      const on = action.userIds?.includes(p.value)
                      return (
                        <button
                          key={p.value}
                          type="button"
                          aria-pressed={!!on}
                          className={`crm-chip ${on ? 'is-on' : ''}`}
                          onClick={() => setA({ userIds: on ? action.userIds!.filter((x) => x !== p.value) : [...(action.userIds ?? []), p.value] })}
                        >
                          {p.label}
                        </button>
                      )
                    })}
                  </div>
                  <p className="crm-field__hint">Sem ninguém marcado, o rodízio é entre todos os vendedores ativos.</p>
                </div>
              )}
            </>
          )}
          {action.type === 'notify' && (
            <>
              <Input label="Aviso" value={action.text ?? ''} onChange={(v) => setA({ text: v })} placeholder="Ex.: {{negociacao}} precisa de atenção" maxLength={200} hint={vars} />
              <Select
                label="Para quem"
                empty={null}
                value={action.to ?? 'deal_owner'}
                onChange={(v) => setA({ to: v })}
                options={[{ value: 'deal_owner', label: 'O responsável pela negociação' }, { value: 'managers', label: 'Os gestores e administradores' }, ...people]}
              />
            </>
          )}
        </fieldset>
        {error && <p className="crm-field__error">{error}</p>}
      </div>
    </Modal>
  )
}
