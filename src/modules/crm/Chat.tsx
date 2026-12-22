import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AlertCircle, Check, CheckCheck, Clock, Loader2, Mail, MessageCircle, Send } from 'lucide-react'
import { chat, crm, whatsappLink, type ChatMessage } from './api'
import { Segmented } from '@/ui/Segmented'
import { Assistant } from './Assistant'
import { errMessage } from './ui'

const time = (iso: string) => {
  const d = new Date(iso)
  const today = new Date().toDateString() === d.toDateString()
  return today
    ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function Tick({ m }: { m: ChatMessage }) {
  if (m.direction === 'in') return null
  switch (m.status) {
    case 'sending':
      return <Clock size={12} aria-label="Enviando" />
    case 'sent':
      return <Check size={13} aria-label="Enviada" />
    case 'delivered':
      return <CheckCheck size={13} aria-label="Entregue" />
    case 'read':
      return <CheckCheck size={13} className="is-read" aria-label="Lida" />
    case 'failed':
      return <AlertCircle size={13} className="is-failed" aria-label="Não enviada" />
  }
  return null
}

/**
 * Conversa de WhatsApp com o contato, dentro do CRM. Atualiza sozinha
 * enquanto está aberta; Enter envia, Shift+Enter quebra a linha.
 */
export function Chat({
  contactId,
  phone,
  tall,
  onSent,
  hideTitle,
  ai,
  dealId,
  onApplied,
}: {
  contactId: string
  phone?: string
  /** Inside the inbox: the list fills the screen. */
  tall?: boolean
  /** A message (WhatsApp or e-mail) went out. */
  onSent?: () => void
  hideTitle?: boolean
  /** The AI assistant is on: show Resumir / Sugerir resposta / Atualizar o CRM. */
  ai?: boolean
  /** The negotiation the AI suggestions act on. */
  dealId?: string
  /** An AI suggestion changed the CRM. */
  onApplied?: () => void
}) {
  const [msgs, setMsgs] = useState<ChatMessage[] | null>(null)
  const [withWho, setWithWho] = useState('')
  const [canSend, setCanSend] = useState(false)
  const [canEmail, setCanEmail] = useState(false)
  const [mode, setMode] = useState<'whatsapp' | 'email'>('whatsapp')
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const stick = useRef(true)

  const load = useCallback(() => {
    chat
      .get(contactId)
      .then((r) => {
        setMsgs(r.messages)
        setCanSend(r.canSend)
        setCanEmail(r.canEmail)
        setWithWho(r.with ?? '')
      })
      .catch(() => setMsgs((m) => m ?? []))
  }, [contactId])

  useEffect(() => {
    setMsgs(null)
    load()
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), 5000)
    return () => window.clearInterval(t)
  }, [load])

  // Keep the newest message in view unless the person scrolled up to read.
  useLayoutEffect(() => {
    const el = listRef.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [msgs])

  const send = async () => {
    const body = text.trim()
    if (!body || busy) return
    setBusy(true)
    setError('')
    const temp: ChatMessage = { id: `tmp-${Date.now()}`, direction: 'out', body, status: 'sending', sentAt: new Date().toISOString() }
    setMsgs((m) => [...(m ?? []), temp])
    setText('')
    stick.current = true
    try {
      const sent = await chat.send(contactId, body)
      setMsgs((m) => (m ?? []).map((x) => (x.id === temp.id ? sent : x)))
      if (sent.status === 'failed') setError(sent.error ?? 'Não foi possível enviar.')
      onSent?.()
    } catch (err) {
      setMsgs((m) => (m ?? []).filter((x) => x.id !== temp.id))
      setText(body)
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const sendEmail = async () => {
    const body = text.trim()
    if (!body || !subject.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const sent = await crm.sendEmail(contactId, subject, body)
      setMsgs((m) => [...(m ?? []), sent])
      stick.current = true
      setText('')
      setSubject('')
      if (sent.status === 'failed') setError(sent.error ?? 'Não foi possível enviar.')
      onSent?.()
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const wa = whatsappLink(phone)
  const emailMode = mode === 'email' && canEmail
  const sendMode = emailMode ? 'email' : canSend ? 'whatsapp' : null

  return (
    <section className={`crm-sec crm-chat ${tall ? 'crm-chat--tall' : ''}`}>
      {(!hideTitle || canEmail) && (
        <h4 className={`crm-sec__title ${hideTitle ? 'crm-chat__bar' : ''}`}>
          {!hideTitle && (
            <>
              <MessageCircle size={14} /> Conversas
            </>
          )}
          <span className="crm-grow" />
          {canEmail && (
            <span className="crm-chat__seg">
              <Segmented
                label="Enviar por"
                value={emailMode ? 'email' : 'whatsapp'}
                onChange={setMode}
                options={[
                  { value: 'whatsapp', label: 'WhatsApp' },
                  { value: 'email', label: 'E-mail' },
                ]}
              />
            </span>
          )}
        </h4>
      )}
      <div
        className="crm-chat__list"
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
        }}
      >
        {msgs === null && (
          <p className="crm-muted crm-chat__empty">
            <Loader2 size={14} className="crm-spin" /> Carregando…
          </p>
        )}
        {msgs?.length === 0 && withWho && <p className="crm-muted crm-chat__empty">A conversa com este cliente está com {withWho}.</p>}
        {msgs?.length === 0 && !withWho && (
          <p className="crm-muted crm-chat__empty">
            {canSend ? 'Nenhuma mensagem ainda. Mande a primeira!' : 'As mensagens trocadas com este cliente aparecem aqui quando o WhatsApp estiver conectado.'}
          </p>
        )}
        {msgs?.map((m) => (
          <div key={m.id} className={`crm-bubble is-${m.direction} ${m.channel === 'email' ? 'is-email' : ''} ${m.status === 'failed' ? 'is-failed' : ''}`} title={m.error}>
            {m.channel === 'email' && (
              <b className="crm-bubble__subject">
                <Mail size={11} /> {m.subject}
              </b>
            )}
            <p>{m.body}</p>
            <small>
              {m.direction === 'out' && m.author && <span>{m.author} · </span>}
              {time(m.sentAt)} <Tick m={m} />
            </small>
          </div>
        ))}
      </div>
      {ai && !withWho && !!msgs?.length && (
        <Assistant
          contactId={contactId}
          dealId={dealId}
          onApplied={onApplied}
          onDraft={(draft) => {
            setMode('whatsapp')
            setText(draft)
            window.setTimeout(() => boxRef.current?.focus(), 0)
          }}
        />
      )}
      {sendMode === 'email' ? (
        <div className="crm-chat__email">
          <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Assunto" aria-label="Assunto do e-mail" />
          <div className="crm-chat__compose">
            <textarea rows={3} value={text} placeholder="Escreva o e-mail… (as respostas chegam no seu e-mail)" onChange={(e) => setText(e.target.value)} />
            <button className="glass-btn glass-btn--primary glass-btn--icon" onClick={sendEmail} disabled={!text.trim() || !subject.trim() || busy} aria-label="Enviar e-mail">
              {busy ? <Loader2 size={16} className="crm-spin" /> : <Send size={16} />}
            </button>
          </div>
        </div>
      ) : sendMode === 'whatsapp' ? (
        <div className="crm-chat__compose">
          <textarea
            ref={boxRef}
            rows={text.length > 80 ? 3 : 1}
            value={text}
            placeholder="Escreva uma mensagem… (Enter envia)"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
          />
          <button className="glass-btn glass-btn--primary glass-btn--icon" onClick={send} disabled={!text.trim() || busy} aria-label="Enviar mensagem">
            {busy ? <Loader2 size={16} className="crm-spin" /> : <Send size={16} />}
          </button>
        </div>
      ) : withWho ? null : (
        <p className="crm-hint">
          {phone ? 'Para conversar por aqui, conecte o WhatsApp na aba Integrações.' : 'Cadastre o telefone do cliente para conversar.'}
          {wa && (
            <>
              {' '}
              Por enquanto:{' '}
              <a href={wa} target="_blank" rel="noreferrer" className="crm-link">
                abrir no WhatsApp
              </a>
            </>
          )}
        </p>
      )}
      {error && <p className="crm-field__error">{error}</p>}
    </section>
  )
}
