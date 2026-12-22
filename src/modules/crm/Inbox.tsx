import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Briefcase, CalendarPlus, CheckCircle2, Loader2, MessageCircle, RotateCcw, Search, X } from 'lucide-react'
import { useShell } from '@/core/shell'
import { GlassSelect } from '@/ui/GlassSelect'
import { crm, formatPhone, inbox, waitedLabel, type Bootstrap, type Contact, type InboxCounts, type InboxItem, type InboxView } from './api'
import { Chat } from './Chat'
import { TaskDialog } from './Tasks'
import { Avatar, errMessage, useDebounced } from './ui'

/** "14:32" today, "ontem", "seg" this week, else "12/11". */
function when(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day(now) - day(d)) / 86_400_000)
  if (diff === 0) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (diff === 1) return 'ontem'
  if (diff < 7) return d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

const POLL_MS = 12_000

/** Only the responsável (or anyone, while it has none) reads a conversation. */
const reads = (c: InboxItem, me: string) => c.unread > 0 && (!c.assignedTo || c.assignedTo.id === me)

/**
 * Caixa de entrada única do WhatsApp: todas as conversas, com quem está cada
 * uma e há quanto tempo o cliente espera resposta. Lista à esquerda e a
 * conversa à direita; no celular, uma coisa de cada vez.
 */
export function InboxView({
  boot,
  openContact,
  onOpenDeal,
  onNewDeal,
  onCounts,
}: {
  boot: Bootstrap
  /** A link (the bell) asked to open this contact's conversation; a new object each time. */
  openContact?: { id: string }
  onOpenDeal: (id: string) => void
  onNewDeal: (c: Contact) => void
  onCounts?: (c: InboxCounts) => void
}) {
  const { toast } = useShell()
  const [view, setView] = useState<InboxView>('all')
  const [q, setQ] = useState('')
  const dq = useDebounced(q, 250)
  const [items, setItems] = useState<InboxItem[] | null>(null)
  const [counts, setCounts] = useState<InboxCounts | null>(null)
  const [selected, setSelected] = useState<string | null>(openContact?.id ?? null)
  // The selected conversation, kept even when the current filter hides it.
  const [current, setCurrent] = useState<InboxItem | null>(null)
  const [task, setTask] = useState(false)
  const [busy, setBusy] = useState(false)
  const [, tick] = useState(0)
  const loaded = useRef(false)
  const selectedRef = useRef(selected)
  selectedRef.current = selected

  const load = useCallback(() => {
    inbox
      .list(view, dq)
      .then((r) => {
        loaded.current = true
        setItems(r.conversations)
        setCounts(r.counts)
        onCounts?.(r.counts)
        const sel = selectedRef.current
        const found = sel ? r.conversations.find((c) => c.contact.id === sel) : undefined
        if (found) {
          setCurrent(found)
          // New messages arrived while it is open: they were read.
          if (reads(found, boot.me) && document.visibilityState === 'visible') inbox.read(found.contact.id).catch(() => {})
        }
      })
      .catch((err) => {
        // Only the first load complains; a failed poll just tries again later.
        if (!loaded.current) toast(errMessage(err))
        loaded.current = true
        setItems((x) => x ?? [])
      })
  }, [view, dq, onCounts, toast, boot.me])

  useEffect(() => {
    load()
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS)
    const again = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', again)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', again)
    }
  }, [load])

  // "há 12 min" keeps counting between polls.
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 30_000)
    return () => window.clearInterval(t)
  }, [])

  useEffect(() => {
    if (openContact) setSelected(openContact.id)
  }, [openContact])

  // Opened from a link: the conversation may be outside the current filter.
  useEffect(() => {
    if (!selected || current?.contact.id === selected) return
    const inList = items?.find((c) => c.contact.id === selected)
    if (inList) return setCurrent(inList)
    if (items === null) return
    const id = selected
    inbox
      .get(id)
      .then((c) => {
        if (selectedRef.current !== id) return
        setCurrent(c)
        if (reads(c, boot.me)) inbox.read(id).catch(() => {})
      })
      .catch(() => {
        if (selectedRef.current !== id) return
        setSelected(null)
        toast('Essa conversa não está disponível para você.')
      })
  }, [selected, items, current, toast, boot.me])

  const open = (c: InboxItem) => {
    setSelected(c.contact.id)
    setCurrent(c)
    if (reads(c, boot.me)) {
      setItems((list) => list?.map((x) => (x.contact.id === c.contact.id ? { ...x, unread: 0 } : x)) ?? null)
      inbox
        .read(c.contact.id)
        .then(() => inbox.summary().then((s) => (setCounts(s), onCounts?.(s))))
        .catch(() => {})
    }
  }

  const change = async (c: { assignedTo?: string; status?: 'open' | 'resolved' }, ok: string) => {
    if (!current) return
    setBusy(true)
    try {
      const next = await inbox.update(current.contact.id, c)
      if (next.status === 'gone') {
        setSelected(null)
        setCurrent(null)
      } else setCurrent(next)
      toast(ok, { tone: 'success' })
      load()
    } catch (err) {
      toast(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const dealAction = async () => {
    if (!current) return
    if (current.deal) return onOpenDeal(current.deal.id)
    try {
      onNewDeal(await crm.contact(current.contact.id))
    } catch (err) {
      toast(errMessage(err))
    }
  }

  const people = [
    { value: '', label: 'Sem responsável' },
    ...boot.users.map((u) => ({ value: u.id, label: u.id === boot.me ? `${u.name} (eu)` : u.name })),
  ]
  const n = (k: keyof InboxCounts) => (counts && counts[k] ? ` · ${counts[k]}` : '')
  const empty: Record<InboxView, string> = {
    mine: 'Nenhuma conversa com você agora.',
    unassigned: 'Todas as conversas têm responsável.',
    waiting: 'Nenhum cliente esperando resposta. 👏',
    all: 'Nenhuma conversa aberta.',
    resolved: 'Nenhuma conversa resolvida ainda.',
  }
  const never = counts && counts.all + counts.resolved === 0 && !dq

  return (
    <div className={`crm-inbox ${current ? 'has-open' : ''}`}>
      <aside className="crm-inbox__side glass">
        <div className="crm-inbox__filters" role="group" aria-label="Quais conversas" data-tour="inbox-filters">
          {(
            [
              ['all', 'Todas', 'all'],
              ['mine', 'Minhas', 'mine'],
              ['unassigned', 'Sem responsável', 'unassigned'],
              ['waiting', 'Sem resposta', 'waiting'],
            ] as [InboxView, string, keyof InboxCounts][]
          ).map(([v, label, k]) => (
            <button key={v} className={`crm-inbox__chip ${view === v ? 'is-on' : ''} ${v === 'waiting' && counts?.waiting ? 'is-alert' : ''}`} aria-pressed={view === v} onClick={() => setView(v)}>
              {label}
              {counts && counts[k] > 0 && <span>{counts[k]}</span>}
            </button>
          ))}
        </div>
        <label className="crm-search crm-inbox__search">
          <Search size={15} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome ou telefone" aria-label="Buscar conversas" />
          {q && (
            <button onClick={() => setQ('')} aria-label="Limpar busca">
              <X size={14} />
            </button>
          )}
        </label>
        <div className="crm-inbox__list" role="list" data-tour="inbox-list">
          {items === null && (
            <p className="crm-muted crm-inbox__empty">
              <Loader2 size={14} className="crm-spin" /> Carregando…
            </p>
          )}
          {items?.length === 0 && (
            <p className="crm-muted crm-inbox__empty">
              {never
                ? boot.whatsapp
                  ? 'Quando um cliente escrever no WhatsApp, a conversa aparece aqui.'
                  : boot.seesAll
                    ? 'Conecte o WhatsApp na aba Integrações e as conversas aparecem aqui.'
                    : 'Quando o WhatsApp da empresa estiver conectado, as conversas aparecem aqui.'
                : dq
                  ? 'Nenhuma conversa encontrada.'
                  : empty[view]}
            </p>
          )}
          {items?.map((c) => (
            <button
              key={c.contact.id}
              role="listitem"
              className={`crm-inbox__item ${c.contact.id === selected ? 'is-on' : ''} ${c.unread ? 'is-unread' : ''}`}
              onClick={() => open(c)}
            >
              <span className="crm-inbox__who">
                <b>{c.contact.name}</b>
                <time dateTime={c.lastMessageAt}>{when(c.lastMessageAt)}</time>
              </span>
              <span className="crm-inbox__line">
                <span className="crm-inbox__preview">
                  {c.lastDirection === 'out' && <span className="crm-muted">Você: </span>}
                  {c.preview || '…'}
                </span>
                {c.unread > 0 && (
                  <span className="crm-inbox__unread" aria-label={`${c.unread} não lidas`}>
                    {c.unread > 99 ? '99+' : c.unread}
                  </span>
                )}
              </span>
              <span className="crm-inbox__meta">
                {c.waitingSince && c.status === 'open' && <span className="crm-inbox__wait">Sem resposta há {waitedLabel(c.waitingSince)}</span>}
                <span className="crm-grow" />
                {c.assignedTo ? (
                  <span className="crm-inbox__owner">
                    <Avatar person={c.assignedTo} size={18} /> {c.assignedTo.id === boot.me ? 'Você' : c.assignedTo.name.split(' ')[0]}
                  </span>
                ) : (
                  <span className="crm-inbox__owner crm-muted">Sem responsável</span>
                )}
              </span>
            </button>
          ))}
        </div>
        <button className="crm-link crm-inbox__resolved" onClick={() => setView(view === 'resolved' ? 'all' : 'resolved')}>
          {view === 'resolved' ? (
            <>
              <ArrowLeft size={12} /> Voltar para as abertas
            </>
          ) : (
            <>
              <CheckCircle2 size={12} /> Ver resolvidas{n('resolved')}
            </>
          )}
        </button>
      </aside>

      <section className="crm-inbox__main glass">
        {!current ? (
          <div className="crm-inbox__placeholder">
            <MessageCircle size={28} />
            <p>Escolha uma conversa para responder.</p>
          </div>
        ) : (
          <>
            <header className="crm-inbox__head">
              <button className="glass-btn glass-btn--icon crm-inbox__back" onClick={() => (setSelected(null), setCurrent(null))} aria-label="Voltar para a lista">
                <ArrowLeft size={16} />
              </button>
              <div className="crm-inbox__title">
                <h3>{current.contact.name}</h3>
                <small>
                  <span className="crm-nowrap">{current.contact.phone ? formatPhone(current.contact.phone) : 'Sem telefone'}</span>
                  {current.status === 'resolved' && ' · Resolvida'}
                  {current.waitingSince && current.status === 'open' && <b className="crm-inbox__wait"> Sem resposta há {waitedLabel(current.waitingSince)}</b>}
                </small>
              </div>
              <div className="crm-inbox__assign">
                <GlassSelect
                  variant="chip"
                  value={current.assignedTo?.id ?? ''}
                  onChange={(v) => v !== (current.assignedTo?.id ?? '') && change({ assignedTo: v }, v ? `Conversa passou para ${boot.users.find((u) => u.id === v)?.name ?? 'outra pessoa'}` : 'Conversa sem responsável')}
                  options={boot.seesAll ? people : people.filter((p) => p.value === '' || p.value === boot.me || p.value === current.assignedTo?.id)}
                  aria-label="Responsável pela conversa"
                  title="Responsável pela conversa"
                  disabled={busy}
                />
              </div>
            </header>
            <div className="crm-inbox__actions">
              {current.dealWith ? (
                <span className="crm-inbox__dealwith" title="Só quem tem a negociação (ou um gestor) pode abri-la">
                  <Briefcase size={14} /> Negociação com {current.dealWith}
                </span>
              ) : (
                <button className="glass-btn" onClick={dealAction}>
                  <Briefcase size={14} /> {current.deal ? 'Abrir negociação' : 'Criar negociação'}
                </button>
              )}
              <button className="glass-btn" onClick={() => setTask(true)}>
                <CalendarPlus size={14} /> Agendar tarefa
              </button>
              <span className="crm-grow" />
              {current.status === 'open' ? (
                <button className="glass-btn" onClick={() => change({ status: 'resolved' }, 'Conversa resolvida. Ela volta se o cliente escrever de novo.')} disabled={busy}>
                  <CheckCircle2 size={14} /> Marcar como resolvida
                </button>
              ) : (
                <button className="glass-btn" onClick={() => change({ status: 'open' }, 'Conversa aberta de novo')} disabled={busy}>
                  <RotateCcw size={14} /> Reabrir
                </button>
              )}
            </div>
            <Chat key={current.contact.id} contactId={current.contact.id} phone={current.contact.phone} tall hideTitle onSent={load} ai={boot.ai} dealId={current.deal?.id} onApplied={load} />
          </>
        )}
      </section>

      {current && (
        <TaskDialog
          open={task}
          boot={boot}
          context={{ contact: { id: current.contact.id, name: current.contact.name, email: current.contact.email }, deal: current.deal ?? undefined }}
          onClose={() => setTask(false)}
          onSaved={() => toast('Tarefa agendada', { tone: 'success' })}
        />
      )}
    </div>
  )
}
