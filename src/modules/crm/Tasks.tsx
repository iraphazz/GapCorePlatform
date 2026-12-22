import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Building2,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  CalendarX2,
  ExternalLink,
  Check,
  CheckCircle2,
  Circle,
  ClipboardList,
  Handshake,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Pencil,
  Phone,
  Plus,
  Trash2,
  UserRound,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react'
import { useShell } from '@/core/shell'
import { EmptyState } from '@/ui/EmptyState'
import { Segmented } from '@/ui/Segmented'
import { GlassSelect } from '@/ui/GlassSelect'
import { crm, dueLabel, isOverdue, TASK_KIND_LABEL, type Bootstrap, type Ref, type Task, type TaskFields, type TaskKind, type TaskWhen } from './api'
import { Toggle } from '@/shell/login/controls'
import { EntityPicker } from './fields'
import { GoogleAgendaCard, useGoogleAgenda } from './google'
import { Avatar, DateField, errMessage, Input, Modal, ReachButtons, Select, TextArea } from './ui'

export const TASK_ICON: Record<TaskKind, LucideIcon> = {
  task: ClipboardList,
  call: Phone,
  whatsapp: MessageCircle,
  email: Mail,
  meeting: Users,
  visit: MapPin,
}

const pad = (n: number) => String(n).padStart(2, '0')
/** Date → "2026-11-05T14:30" (local), the value of the date-and-time field. */
const localInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`

/** Quick picks for "quando?": the next round hour, tomorrow 9h, next Monday 9h. */
function quickDates() {
  const now = new Date()
  const inHour = new Date(now)
  inHour.setMinutes(0, 0, 0)
  inHour.setHours(inHour.getHours() + 1)
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  tomorrow.setHours(9, 0, 0, 0)
  const monday = new Date(now)
  monday.setDate(now.getDate() + ((8 - now.getDay()) % 7 || 7))
  monday.setHours(9, 0, 0, 0)
  return [
    { label: 'Daqui a pouco', d: inHour },
    { label: 'Amanhã 9h', d: tomorrow },
    { label: 'Segunda 9h', d: monday },
  ]
}

export interface TaskContext {
  deal?: Ref
  contact?: Ref & { email?: string }
  organization?: Ref
}

/** 95 → "1h 35min". */
export const durationLabel = (m: number) => (m <= 0 ? 'Sem duração' : m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)}h ${m % 60}min` : `${m / 60}h`)

const DURATIONS = [0, ...Array.from({ length: 96 }, (_, i) => (i + 1) * 5)]

/** Duração: − / + in 5-minute steps, or pick from the list (5 min up to 8 h). */
function DurationField({ value, onChange }: { value: number; onChange: (m: number) => void }) {
  const step = (d: number) => onChange(Math.min(480, Math.max(0, Math.round((value + d) / 5) * 5)))
  return (
    <div className="crm-field">
      <span className="crm-field__label">Duração</span>
      <div className="crm-field__box crm-dur">
        <button type="button" className="crm-dur__btn" onClick={() => step(-5)} disabled={value <= 0} aria-label="Menos 5 minutos">
          <Minus size={14} />
        </button>
        <GlassSelect
          variant="field"
          value={String(value)}
          onChange={(v) => onChange(Number(v))}
          aria-label="Duração"
          options={DURATIONS.map((m) => ({ value: String(m), label: durationLabel(m) }))}
        />
        <button type="button" className="crm-dur__btn" onClick={() => step(5)} disabled={value >= 480} aria-label="Mais 5 minutos">
          <Plus size={14} />
        </button>
      </div>
    </div>
  )
}

/** Google Agenda part of the task window: where it goes, Meet, who is invited. */
function CalendarOptions({
  boot,
  owner,
  kind,
  contact,
  where,
  setWhere,
  meet,
  setMeet,
  invite,
  setInvite,
  guests,
  setGuests,
  existing,
}: {
  boot: Bootstrap
  owner: string
  kind: TaskKind
  contact: { name: string; email?: string } | null
  where: 'crm' | 'google'
  setWhere: (v: 'crm' | 'google') => void
  meet: boolean
  setMeet: (v: boolean) => void
  invite: boolean
  setInvite: (v: boolean) => void
  guests: string
  setGuests: (v: string) => void
  existing: Task['calendar']
}) {
  const [status, setStatus] = useState(boot.google)
  const g = useGoogleAgenda(status, setStatus)
  const mine = owner === boot.me
  const connected = (mine && status.connected) || boot.googleUsers.includes(owner)
  const ownerName = boot.users.find((u) => u.id === owner)?.name ?? 'O responsável'
  if (!boot.google.available) return null
  if (!connected && !existing) {
    return mine ? (
      <div className="crm-gcal crm-gcal--inline">
        <span className="crm-gcal__icon">
          <CalendarPlus size={18} />
        </span>
        <div className="crm-gcal__text">
          <b>Quer esta tarefa no seu Google Agenda?</b>
          <small>Conecte uma vez e escolha, em cada tarefa, se ela vai só para o CRM ou também para a sua agenda.</small>
        </div>
        <button type="button" className="glass-btn" disabled={g.busy} onClick={async () => (await g.connect()) && setWhere('google')}>
          {g.busy ? <Loader2 size={14} className="crm-spin" /> : <CalendarPlus size={14} />} Conectar
        </button>
      </div>
    ) : (
      <p className="crm-hint">{ownerName} ainda não conectou o Google Agenda — a tarefa fica só no CRM.</p>
    )
  }
  return (
    <div className="crm-calopts">
      <div className="crm-field">
        <span className="crm-field__label">Onde criar</span>
        <Segmented
          value={where}
          onChange={setWhere}
          label="Onde criar a tarefa"
          options={[
            { value: 'crm', label: 'Só no CRM' },
            { value: 'google', label: mine ? 'CRM + meu Google Agenda' : `CRM + agenda de ${ownerName.split(' ')[0]}` },
          ]}
        />
      </div>
      <AnimatePresence initial={false}>
        {where === 'google' && (
          <motion.div
            className="crm-calopts__more"
            initial={{ opacity: 0, height: 0, filter: 'blur(6px)' }}
            animate={{ opacity: 1, height: 'auto', filter: 'blur(0px)' }}
            exit={{ opacity: 0, height: 0, filter: 'blur(6px)' }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <Toggle checked={meet} onChange={setMeet} label={kind === 'meeting' ? 'Criar a reunião no Google Meet (link no convite)' : 'Criar link do Google Meet'} />
            {contact &&
              (contact.email ? (
                <Toggle checked={invite} onChange={setInvite} label={`Convidar ${contact.name} — o convite chega em ${contact.email}`} />
              ) : (
                <p className="crm-hint">
                  <Mail size={12} /> {contact.name} não tem e-mail cadastrado — cadastre para mandar o convite.
                </p>
              ))}
            <Input label="Outros convidados (opcional)" value={guests} onChange={setGuests} placeholder="email@empresa.com, outro@empresa.com" inputMode="email" />
            {existing?.url && (
              <a className="crm-link" href={existing.url} target="_blank" rel="noreferrer">
                <ExternalLink size={12} /> Ver o evento no Google Agenda
              </a>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Nova tarefa / editar tarefa. */
export function TaskDialog({
  open,
  boot,
  task,
  context,
  onClose,
  onSaved,
}: {
  open: boolean
  boot: Bootstrap
  task?: Task | null
  context?: TaskContext
  onClose: () => void
  onSaved: (t: Task) => void
}) {
  const [kind, setKind] = useState<TaskKind>('call')
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [due, setDue] = useState('')
  const [duration, setDuration] = useState(30)
  const [owner, setOwner] = useState('')
  const [contact, setContact] = useState<Ref | null>(null)
  const [org, setOrg] = useState<Ref | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [where, setWhere] = useState<'crm' | 'google'>('crm')
  const [meet, setMeet] = useState(false)
  const [invite, setInvite] = useState(false)
  const [guests, setGuests] = useState('')
  const [contactEmail, setContactEmail] = useState<string | undefined>()
  const { toast } = useShell()

  useEffect(() => {
    if (!open) return
    setError('')
    if (task) {
      setKind(task.kind)
      setTitle(task.title)
      setNotes(task.notes ?? '')
      setDue(localInput(new Date(task.dueAt)))
      setDuration(task.durationMin ?? 0)
      setOwner(task.owner?.id ?? '')
      setContact(task.contact ? { id: task.contact.id, name: task.contact.name } : null)
      setContactEmail(task.contact?.email)
      setOrg(task.organization)
      const att = task.calendar?.attendees ?? []
      const ce = task.contact?.email?.toLowerCase()
      setWhere(task.calendar ? 'google' : 'crm')
      setMeet(!!task.calendar?.meetUrl)
      setInvite(!!ce && att.includes(ce))
      setGuests(att.filter((a) => a !== ce).join(', '))
    } else {
      setKind('call')
      setTitle('')
      setNotes('')
      setDue(localInput(quickDates()[0].d))
      setDuration(30)
      setOwner(boot.me)
      setContact(context?.contact ?? null)
      setContactEmail(context?.contact?.email)
      setOrg(context?.organization ?? null)
      setWhere(boot.google?.connected ? 'google' : 'crm')
      setMeet(false)
      setInvite(false)
      setGuests('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task, context?.deal?.id, context?.contact?.id, context?.organization?.id, boot.me])

  // The contact's e-mail, for "convidar por e-mail".
  useEffect(() => {
    if (!open || !contact) return
    if (contact.id === (task?.contact?.id ?? context?.contact?.id) && (task?.contact?.email ?? context?.contact?.email)) return
    let alive = true
    crm
      .contact(contact.id)
      .then((c) => alive && setContactEmail(c.email || undefined))
      .catch(() => {})
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contact?.id])

  // Meetings get a Meet link by default.
  useEffect(() => {
    if (open && !task && kind === 'meeting') setMeet(true)
  }, [open, task, kind])

  const save = async () => {
    if (!due) return setError('Escolha a data e a hora.')
    setBusy(true)
    setError('')
    const f: TaskFields = { kind, title: title.trim(), notes, dueAt: new Date(due).toISOString(), durationMin: duration }
    if (boot.seesAll && owner) f.ownerId = owner
    const ownerId = owner || boot.me
    const canGoogle = boot.google?.available && (boot.googleUsers.includes(ownerId) || (ownerId === boot.me && boot.google.connected) || !!task?.calendar)
    if (canGoogle) {
      f.calendar = where === 'google'
      if (f.calendar) {
        f.meet = meet
        f.inviteContact = invite && !!contactEmail
        f.guests = guests
          .split(/[,;\s]+/)
          .map((x) => x.trim())
          .filter(Boolean)
      }
    }
    const deal = task?.deal ?? context?.deal
    if (!deal) {
      f.contactId = contact?.id ?? ''
      f.organizationId = org?.id ?? ''
    }
    try {
      const t = task ? await crm.updateTask(task.id, f) : await crm.createTask({ ...f, dealId: deal?.id })
      onSaved(t)
      onClose()
      if (t.warning) toast(t.warning, { icon: CalendarX2 })
      else if (t.calendar && f.calendar && !task?.calendar)
        toast(t.calendar.attendees.length ? 'Tarefa agendada e convite enviado pelo Google Agenda 📅' : 'Tarefa agendada no CRM e no seu Google Agenda 📅', {
          tone: 'success',
          icon: CalendarCheck2,
        })
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const deal = task?.deal ?? context?.deal
  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropCloses={false}
      title={task ? 'Editar tarefa' : 'Nova tarefa'}
      subtitle={deal ? `Na negociação “${deal.name}”` : 'O que você precisa fazer, e quando?'}
      footer={
        <>
          <button className="glass-btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="glass-btn glass-btn--primary" disabled={busy} onClick={save}>
            {busy ? <Loader2 size={15} className="crm-spin" /> : <Check size={15} />} {task ? 'Salvar' : 'Agendar'}
          </button>
        </>
      }
    >
      <div className="crm-form">
        <div className="crm-field">
          <span className="crm-field__label">Tipo</span>
          <div className="crm-chips crm-taskkinds" role="radiogroup" aria-label="Tipo da tarefa">
            {(Object.keys(TASK_KIND_LABEL) as TaskKind[]).map((k) => {
              const Icon = TASK_ICON[k]
              return (
                <button key={k} type="button" role="radio" aria-checked={kind === k} className={`crm-chip ${kind === k ? 'is-on' : ''}`} onClick={() => setKind(k)}>
                  <Icon size={13} /> {TASK_KIND_LABEL[k]}
                </button>
              )
            })}
          </div>
        </div>
        <Input label="O que fazer" value={title} onChange={setTitle} placeholder={`Ex.: ${kind === 'call' ? 'Ligar para confirmar a proposta' : kind === 'meeting' ? 'Apresentar a proposta' : 'Mandar o orçamento'}`} />
        <div className="crm-field">
          <span className="crm-field__label">Quando</span>
          <div className="crm-chips">
            {quickDates().map((q) => (
              <button key={q.label} type="button" className={`crm-chip ${due === localInput(q.d) ? 'is-on' : ''}`} onClick={() => setDue(localInput(q.d))}>
                {q.label}
              </button>
            ))}
          </div>
        </div>
        <div className="crm-form__row">
          <DateField label="Data e hora" withTime value={due} onChange={setDue} />
          <DurationField value={duration} onChange={setDuration} />
        </div>
        {!deal && (
          <div className="crm-form__row">
            <EntityPicker kind="contacts" label="Contato (opcional)" value={contact} onChange={setContact} />
            <EntityPicker kind="organizations" label="Empresa (opcional)" value={org} onChange={setOrg} />
          </div>
        )}
        {boot.seesAll && (
          <Select label="Responsável" value={owner} empty={null} onChange={setOwner} options={boot.users.map((u) => ({ value: u.id, label: u.name }))} />
        )}
        <TextArea label="Detalhes (opcional)" value={notes} onChange={setNotes} placeholder="Algo para lembrar na hora" rows={2} />
        <CalendarOptions
          boot={boot}
          owner={owner || boot.me}
          kind={kind}
          contact={contact ? { name: contact.name, email: contactEmail } : null}
          where={where}
          setWhere={setWhere}
          meet={meet}
          setMeet={setMeet}
          invite={invite}
          setInvite={setInvite}
          guests={guests}
          setGuests={setGuests}
          existing={task?.calendar ?? null}
        />
        {error && <p className="crm-alert">{error}</p>}
      </div>
    </Modal>
  )
}

/** One task line: check to complete, click to edit. */
export function TaskRow({
  task: t,
  onToggle,
  onEdit,
  onDelete,
  onOpenDeal,
  showLinks = true,
}: {
  task: Task
  onToggle: () => void
  onEdit: () => void
  onDelete: () => void
  onOpenDeal?: (id: string) => void
  showLinks?: boolean
}) {
  const Icon = TASK_ICON[t.kind]
  const late = !t.doneAt && isOverdue(t.dueAt)
  return (
    <div className={`crm-task ${t.doneAt ? 'is-done' : ''} ${late ? 'is-late' : ''}`}>
      <button className="crm-task__check" onClick={onToggle} aria-label={t.doneAt ? 'Marcar como não feita' : 'Marcar como feita'} title={t.doneAt ? 'Desfazer' : 'Feito!'}>
        {t.doneAt ? <CheckCircle2 size={20} /> : <Circle size={20} />}
      </button>
      <span className="crm-task__icon" title={TASK_KIND_LABEL[t.kind]}>
        <Icon size={14} />
      </span>
      <div className="crm-task__main" onClick={onEdit} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onEdit()}>
        <b>{t.title}</b>
        <small>
          <span className={`crm-task__due ${late ? 'is-late' : ''}`}>
            <CalendarClock size={11} /> {late ? 'Atrasada · ' : ''}
            {dueLabel(t.dueAt)}
          </span>
          {showLinks && t.deal && (
            <button
              className="crm-task__link"
              onClick={(e) => {
                e.stopPropagation()
                onOpenDeal?.(t.deal!.id)
              }}
            >
              <Handshake size={11} /> {t.deal.name}
            </button>
          )}
          {showLinks && !t.deal && t.contact && (
            <span>
              <UserRound size={11} /> {t.contact.name}
            </span>
          )}
          {showLinks && !t.deal && !t.contact && t.organization && (
            <span>
              <Building2 size={11} /> {t.organization.name}
            </span>
          )}
        </small>
        {t.notes && <p className="crm-task__notes">{t.notes}</p>}
        {t.calendar && (
          <small className="crm-task__cal">
            {t.calendar.url && (
              <a href={t.calendar.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="Abrir no Google Agenda">
                <CalendarCheck2 size={11} /> No Google Agenda
              </a>
            )}
            {t.calendar.meetUrl && !t.doneAt && (
              <a className="is-meet" href={t.calendar.meetUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="Entrar na reunião do Google Meet">
                <Video size={11} /> Entrar no Meet
              </a>
            )}
            {t.calendar.attendees.length > 0 && (
              <span title={t.calendar.attendees.join(', ')}>
                <Users size={11} /> {t.calendar.attendees.length} {t.calendar.attendees.length === 1 ? 'convidado' : 'convidados'}
              </span>
            )}
          </small>
        )}
      </div>
      <ReachButtons phone={t.contact?.phone} compact />
      <Avatar person={t.owner} size={22} />
      <span className="crm-task__tools">
        <button className="glass-btn glass-btn--icon" onClick={onEdit} aria-label="Editar tarefa">
          <Pencil size={13} />
        </button>
        <button className="glass-btn glass-btn--icon" onClick={onDelete} aria-label="Excluir tarefa">
          <Trash2 size={13} />
        </button>
      </span>
    </div>
  )
}

/** Shared actions (complete with undo, delete with undo) over a task list. */
function useTaskActions(setList: (fn: (l: Task[] | null) => Task[] | null) => void, onChange?: () => void) {
  const { toast } = useShell()
  const upsert = (t: Task) => setList((l) => (l ? (l.some((x) => x.id === t.id) ? l.map((x) => (x.id === t.id ? t : x)) : [...l, t]) : [t]))
  const toggle = async (t: Task) => {
    const done = !t.doneAt
    upsert({ ...t, doneAt: done ? new Date().toISOString() : null })
    try {
      const n = await crm.updateTask(t.id, { done })
      upsert(n)
      onChange?.()
      if (done)
        toast('Tarefa concluída! ✅', {
          tone: 'success',
          action: { label: 'Desfazer', run: () => crm.updateTask(t.id, { done: false }).then((x) => (upsert(x), onChange?.())) },
        })
    } catch (err) {
      upsert(t)
      toast(errMessage(err))
    }
  }
  const remove = async (t: Task) => {
    setList((l) => l?.filter((x) => x.id !== t.id) ?? null)
    try {
      await crm.deleteTask(t.id)
      onChange?.()
      toast('Tarefa excluída', { icon: Trash2, action: { label: 'Desfazer', run: () => crm.restoreTask(t.id).then(() => (upsert(t), onChange?.())) } })
    } catch (err) {
      upsert(t)
      toast(errMessage(err))
    }
  }
  return { upsert, toggle, remove }
}

/** "Próximas tarefas" inside a deal, contact or company panel. */
export function TaskList({ boot, context, filter, onChange }: { boot: Bootstrap; context: TaskContext; filter: { dealId?: string; contactId?: string; organizationId?: string }; onChange?: () => void }) {
  const [list, setList] = useState<Task[] | null>(null)
  const [showDone, setShowDone] = useState(false)
  const [editing, setEditing] = useState<Task | 'new' | null>(null)
  const load = useCallback(() => {
    crm
      .tasks({ ...filter, when: 'all' })
      .then(setList)
      .catch(() => setList([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter.dealId, filter.contactId, filter.organizationId])
  useEffect(load, [load])
  const act = useTaskActions(setList, onChange)
  const open = (list ?? []).filter((t) => !t.doneAt).sort((a, b) => a.dueAt.localeCompare(b.dueAt))
  const done = (list ?? []).filter((t) => t.doneAt)

  return (
    <section className="crm-sec">
      <h4 className="crm-sec__title">
        <CalendarClock size={14} /> Tarefas
        <span className="crm-grow" />
        <button className="glass-btn crm-sec__btn" onClick={() => setEditing('new')}>
          <Plus size={13} /> Agendar
        </button>
      </h4>
      {list && open.length === 0 && (
        <p className="crm-hint crm-task-empty">
          Nada agendado. <b>Toda negociação precisa de um próximo passo</b> — agende uma ligação, mensagem ou reunião.
        </p>
      )}
      {open.map((t) => (
        <TaskRow key={t.id} task={t} showLinks={false} onToggle={() => act.toggle(t)} onEdit={() => setEditing(t)} onDelete={() => act.remove(t)} />
      ))}
      {done.length > 0 && (
        <button className="crm-link crm-task-more" onClick={() => setShowDone((x) => !x)}>
          {showDone ? 'Esconder concluídas' : `Ver ${done.length} ${done.length === 1 ? 'concluída' : 'concluídas'}`}
        </button>
      )}
      {showDone &&
        done.map((t) => <TaskRow key={t.id} task={t} showLinks={false} onToggle={() => act.toggle(t)} onEdit={() => setEditing(t)} onDelete={() => act.remove(t)} />)}
      <TaskDialog
        open={!!editing}
        boot={boot}
        task={editing === 'new' ? null : editing}
        context={context}
        onClose={() => setEditing(null)}
        onSaved={(t) => {
          act.upsert(t)
          onChange?.()
        }}
      />
    </section>
  )
}

const GROUPS: { id: string; label: string; test: (t: Task, end: number) => boolean }[] = [
  { id: 'late', label: 'Atrasadas', test: (t) => !t.doneAt && isOverdue(t.dueAt) },
  { id: 'today', label: 'Hoje', test: (t, end) => !t.doneAt && !isOverdue(t.dueAt) && Date.parse(t.dueAt) < end },
  { id: 'next', label: 'Próximos dias', test: (t, end) => !t.doneAt && Date.parse(t.dueAt) >= end },
  { id: 'done', label: 'Concluídas', test: (t) => !!t.doneAt },
]

/** A aba Tarefas: everything to do, grouped by when. */
export function TasksView({ boot, onOpenDeal, onChange }: { boot: Bootstrap; onOpenDeal: (id: string) => void; onChange?: () => void }) {
  const [when, setWhen] = useState<'open' | 'done'>('open')
  const [owner, setOwner] = useState(boot.seesAll ? '' : boot.me)
  const [list, setList] = useState<Task[] | null>(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState<Task | 'new' | null>(null)

  const load = useCallback(() => {
    crm
      .tasks({ when: when as TaskWhen, ownerId: owner || undefined })
      .then(setList)
      .catch((err) => setError(errMessage(err)))
  }, [when, owner])
  useEffect(load, [load])
  const act = useTaskActions(setList, onChange)

  const end = useMemo(() => {
    const d = new Date()
    d.setHours(24, 0, 0, 0)
    return d.getTime()
  }, [])
  const groups = GROUPS.map((g) => ({ ...g, items: (list ?? []).filter((t) => g.test(t, end)).sort((a, b) => (g.id === 'done' ? b.doneAt!.localeCompare(a.doneAt!) : a.dueAt.localeCompare(b.dueAt))) })).filter(
    (g) => g.items.length > 0,
  )

  return (
    <div className="crm-tasks">
      <div className="crm-toolbar">
        <Segmented
          value={when}
          onChange={setWhen}
          options={[
            { value: 'open', label: 'A fazer' },
            { value: 'done', label: 'Concluídas' },
          ]}
        />
        {boot.seesAll && (
          <GlassSelect
            value={owner}
            onChange={setOwner}
            aria-label="Responsável"
            options={[{ value: '', label: 'Toda a equipe' }, ...boot.users.map((u) => ({ value: u.id, label: u.id === boot.me ? `${u.name} (eu)` : u.name }))]}
          />
        )}
        <span className="crm-grow" />
        <button className="glass-btn glass-btn--primary" onClick={() => setEditing('new')} data-tour="task-new">
          <Plus size={15} /> Nova tarefa
        </button>
      </div>
      {boot.google?.available && !boot.google.connected && (
        <div className="lg-appear crm-tasks__gcal">
          <GoogleAgendaCard status={boot.google} />
        </div>
      )}
      {error && <p className="crm-alert">{error}</p>}
      {!list && <p className="crm-muted">Carregando…</p>}
      {list && groups.length === 0 && (
        <div className="crm-people__empty">
          <EmptyState
            icon={CheckCircle2}
            title={when === 'done' ? 'Nenhuma tarefa concluída ainda' : 'Tudo em dia! 🎉'}
            hint={
              when === 'done'
                ? 'Quando você marcar uma tarefa como feita, ela aparece aqui.'
                : 'Agende o próximo passo de cada cliente: clique em “Nova tarefa”, no canto superior direito, para marcar uma ligação, mensagem ou reunião.'
            }
          />
        </div>
      )}
      {groups.map((g) => (
        <section key={g.id} className={`crm-taskgroup is-${g.id}`}>
          <h3>
            {g.label} <span className="chip">{g.items.length}</span>
          </h3>
          {g.items.map((t) => (
            <TaskRow key={t.id} task={t} onToggle={() => act.toggle(t)} onEdit={() => setEditing(t)} onDelete={() => act.remove(t)} onOpenDeal={onOpenDeal} />
          ))}
        </section>
      ))}
      <TaskDialog
        open={!!editing}
        boot={boot}
        task={editing === 'new' ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          load()
          onChange?.()
        }}
      />
    </div>
  )
}
