import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Bot, Check, MessageSquareText, Pencil, Send, Trash2, X, Zap } from 'lucide-react'
import { ago } from '@/core/format'
import { useShell } from '@/core/shell'
import { brlCents, crm, dueLabel, TASK_KIND_LABEL, type CrmEvent, type Note, type TaskKind } from './api'
import { errMessage } from './ui'

const FIELD: Record<string, string> = {
  title: 'nome', value: 'valor', rating: 'qualificação', expectedCloseOn: 'previsão de fechamento', contact: 'contato',
  organization: 'empresa', owner: 'responsável', source: 'fonte', name: 'nome', phone: 'telefone', email: 'e-mail',
  jobTitle: 'cargo', legalName: 'razão social', cnpj: 'CNPJ', website: 'site', segment: 'segmento', address: 'endereço',
  city: 'cidade', state: 'UF', custom: 'campos extras', products: 'produtos',
}
const fields = (d: Record<string, unknown>) => ((d.fields as string[]) ?? []).map((f) => FIELD[f] ?? f).join(', ')

/** One history line in plain Portuguese. */
export function describe(e: CrmEvent) {
  const d = e.data
  switch (e.type) {
    case 'deal.created':
      return 'criou a negociação'
    case 'deal.stage_changed':
      return (
        <>
          moveu de <b>{String(d.from)}</b> <ArrowRight size={11} /> <b>{String(d.to)}</b>
        </>
      )
    case 'deal.won':
      return <>marcou como <b className="is-won">vendida</b> {d.valueCents ? `(${brlCents(Number(d.valueCents))})` : ''} 🎉</>
    case 'deal.lost':
      return (
        <>
          marcou como <b className="is-lost">perdida</b>
          {d.reason ? ` — ${String(d.reason)}` : ''}
          {d.note ? `: “${String(d.note)}”` : ''}
        </>
      )
    case 'deal.reopened':
      return 'reabriu a negociação'
    case 'deal.restored':
    case 'contact.restored':
    case 'organization.restored':
      return 'restaurou da lixeira'
    case 'deal.deleted':
    case 'contact.deleted':
    case 'organization.deleted':
      return 'excluiu'
    case 'contact.created':
      return 'cadastrou o contato'
    case 'organization.created':
      return 'cadastrou a empresa'
    case 'organization.enriched':
    case 'contact.enriched':
      return <>preencheu sozinho: {fields(d)}</>
    case 'note.created':
      return 'fez uma anotação'
    case 'note.updated':
      return 'editou uma anotação'
    case 'note.deleted':
      return 'apagou uma anotação'
    case 'message.received':
      return <>recebeu mensagem: “{String(d.preview ?? '')}”</>
    case 'message.sent':
      return d.channel === 'email' ? (
        <>
          enviou e-mail: “{String(d.preview ?? '')}”{d.ok === false && ' (falhou)'}
        </>
      ) : (
        <>enviou mensagem: “{String(d.preview ?? '')}”</>
      )
    case 'proposal.created':
      return <>gerou a <b>proposta nº {String(d.number)}</b>{d.totalCents ? ` (${brlCents(Number(d.totalCents))})` : ''}</>
    case 'proposal.sent':
      return (
        <>
          {d.channel === 'whatsapp' ? 'enviou no WhatsApp' : d.channel === 'email' ? 'enviou por e-mail' : 'gerou o link da'} a <b>proposta nº {String(d.number)}</b>
        </>
      )
    case 'proposal.viewed':
      return <>abriu a <b>proposta nº {String(d.number)}</b></>
    case 'proposal.accepted':
      return <>aceitou a <b className="is-won">proposta nº {String(d.number)}</b> 🎉</>
    case 'proposal.declined':
      return (
        <>
          recusou a <b className="is-lost">proposta nº {String(d.number)}</b>
          {d.reason ? `: “${String(d.reason)}”` : ''}
        </>
      )
    case 'automation.ran':
      return String(d.what ?? 'rodou')
    case 'automation.failed':
      return <>não funcionou: {String(d.error ?? '')}</>
    case 'conversation.assigned':
      return d.to ? <>passou a conversa para <b>{String(d.to)}</b></> : 'deixou a conversa sem responsável'
    case 'conversation.resolved':
      return 'marcou a conversa como resolvida'
    case 'conversation.reopened':
      return 'reabriu a conversa'
    case 'task.created':
    case 'task.completed':
    case 'task.reopened':
    case 'task.rescheduled':
    case 'task.deleted': {
      const what = `${TASK_KIND_LABEL[d.kind as TaskKind] ?? 'Tarefa'}: “${String(d.target ?? '')}”`
      const verb = { 'task.created': 'agendou', 'task.completed': 'concluiu', 'task.reopened': 'reabriu', 'task.rescheduled': 'remarcou', 'task.deleted': 'excluiu a tarefa' }[e.type]
      return (
        <>
          {verb} <b>{what}</b>
          {(e.type === 'task.created' || e.type === 'task.rescheduled') && d.dueAt ? ` para ${dueLabel(String(d.dueAt))}` : ''}
        </>
      )
    }
  }
  if (e.type.endsWith('.updated')) return <>alterou {fields(d)}</>
  return e.type
}

/** Anotações + Histórico of a record. */
function NoteItem({ n, canEdit, onChanged }: { n: Note; canEdit: boolean; onChanged: () => void }) {
  const { toast } = useShell()
  const [editing, setEditing] = useState(false)
  const [body, setBody] = useState(n.body)
  const save = async () => {
    try {
      await crm.editNote(n.id, body)
      setEditing(false)
      onChanged()
    } catch (err) {
      toast(errMessage(err))
    }
  }
  return (
    <article className="crm-noteitem">
      {editing ? (
        <div className="crm-note-box">
          <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} autoFocus />
          <span className="crm-noteitem__tools">
            <button className="glass-btn glass-btn--icon" onClick={save} disabled={!body.trim()} aria-label="Salvar anotação">
              <Check size={13} />
            </button>
            <button className="glass-btn glass-btn--icon" onClick={() => (setBody(n.body), setEditing(false))} aria-label="Cancelar">
              <X size={13} />
            </button>
          </span>
        </div>
      ) : (
        <p>{n.body}</p>
      )}
      <small>
        {n.author || 'Integração'} · {ago(n.createdAt)}
        {n.source !== 'manual' && ` · via ${n.source}`}
        {canEdit && !editing && (
          <span className="crm-noteitem__tools">
            <button onClick={() => setEditing(true)} aria-label="Editar anotação" title="Editar">
              <Pencil size={11} />
            </button>
            <button
              aria-label="Apagar anotação"
              title="Apagar"
              onClick={async () => {
                try {
                  await crm.deleteNote(n.id)
                  onChanged()
                  toast('Anotação apagada', { icon: Trash2 })
                } catch (err) {
                  toast(errMessage(err))
                }
              }}
            >
              <Trash2 size={11} />
            </button>
          </span>
        )}
      </small>
    </article>
  )
}

export function History({
  entity,
  id,
  refreshKey = 0,
  me,
  manager,
}: {
  entity: 'deals' | 'contacts' | 'organizations'
  id: string
  refreshKey?: number
  me?: string
  manager?: boolean
}) {
  const [data, setData] = useState<{ events: CrmEvent[]; notes: Note[] } | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    crm.timeline(entity, id).then(setData).catch((err) => setError(errMessage(err)))
  }, [entity, id])
  useEffect(load, [load, refreshKey])

  const add = async () => {
    if (!text.trim()) return
    setBusy(true)
    setError('')
    try {
      await crm.addNote(entity, id, text)
      setText('')
      load()
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className="crm-sec">
        <h4 className="crm-sec__title">
          <MessageSquareText size={14} /> Anotações
        </h4>
        <div className="crm-note-box">
          <textarea
            rows={2}
            value={text}
            placeholder="Escreva o que conversou, combinou ou precisa lembrar…"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) add()
            }}
          />
          <button className="glass-btn glass-btn--primary" disabled={!text.trim() || busy} onClick={add}>
            <Send size={14} /> Salvar
          </button>
        </div>
        {error && <p className="crm-field__error">{error}</p>}
        {data?.notes.map((n) => (
          <NoteItem key={n.id + n.body} n={n} canEdit={!!manager || (!!me && n.authorId === me)} onChanged={load} />
        ))}
      </section>
      <section className="crm-sec">
        <h4 className="crm-sec__title">Histórico</h4>
        <ol className="crm-history">
          {data?.events.map((e) => (
            <li key={e.id} className={`is-${e.actorKind}`}>
              <span className="crm-history__dot">
                {e.actorKind === 'integration' && <Bot size={10} />}
                {e.actorKind === 'system' && <Zap size={10} />}
              </span>
              <div>
                <p>
                  <b>{e.actorName || 'Sistema'}</b> {describe(e)}
                </p>
                <small>{ago(e.createdAt)}</small>
              </div>
            </li>
          ))}
          {data && data.events.length === 0 && <li className="crm-muted">Nada por aqui ainda.</li>}
        </ol>
      </section>
    </>
  )
}
