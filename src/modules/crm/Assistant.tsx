import { useState } from 'react'
import { Check, Loader2, MessageSquareQuote, RefreshCw, Sparkles, Wand2, X } from 'lucide-react'
import { ai, type AISuggestion, type AISummary, type Ref } from './api'
import { errMessage } from './ui'

type Mode = 'summary' | 'replies' | 'update'

/**
 * Assistente GapCore dentro da conversa: resume, sugere respostas (que o
 * vendedor edita antes de mandar — nada sai sozinho) e sugere atualizações
 * para o CRM, uma de cada vez, com "Aplicar" ou "Ignorar".
 */
export function Assistant({
  contactId,
  dealId,
  onDraft,
  onApplied,
}: {
  contactId: string
  /** The negotiation the suggestions act on (none: the contact's open one). */
  dealId?: string
  /** Puts a draft in the message box. */
  onDraft: (text: string) => void
  /** Something was applied: the screen reloads what changed. */
  onApplied?: () => void
}) {
  const [mode, setMode] = useState<Mode | null>(null)
  const [busy, setBusy] = useState<Mode | null>(null)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState<AISummary | null>(null)
  const [replies, setReplies] = useState<string[] | null>(null)
  const [update, setUpdate] = useState<{ deal: Ref | null; suggestions: AISuggestion[] } | null>(null)
  const [done, setDone] = useState<Record<string, 'applied' | 'ignored' | 'busy'>>({})

  const run = async (m: Mode) => {
    setMode(m)
    setBusy(m)
    setError('')
    try {
      if (m === 'summary') setSummary(await ai.summary(contactId))
      if (m === 'replies') setReplies(await ai.replies(contactId))
      if (m === 'update') {
        setDone({})
        setUpdate(await ai.suggest(contactId, dealId))
      }
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(null)
    }
  }

  const apply = async (s: AISuggestion) => {
    setDone((d) => ({ ...d, [s.id]: 'busy' }))
    try {
      await ai.apply(contactId, update?.deal?.id ?? dealId, s)
      setDone((d) => ({ ...d, [s.id]: 'applied' }))
      onApplied?.()
    } catch (err) {
      setDone((d) => {
        const n = { ...d }
        delete n[s.id]
        return n
      })
      setError(errMessage(err))
    }
  }

  const close = () => {
    setMode(null)
    setError('')
  }

  return (
    <div className="crm-assist">
      <div className="crm-assist__bar" role="group" aria-label="Assistente de IA">
        <Sparkles size={14} className="crm-assist__spark" />
        {(
          [
            ['summary', 'Resumir', MessageSquareQuote],
            ['replies', 'Sugerir resposta', Wand2],
            ['update', 'Atualizar o CRM', RefreshCw],
          ] as const
        ).map(([m, label, Icon]) => (
          <button key={m} className={`crm-assist__btn ${mode === m ? 'is-on' : ''}`} onClick={() => run(m)} disabled={!!busy}>
            {busy === m ? <Loader2 size={13} className="crm-spin" /> : <Icon size={13} />} {label}
          </button>
        ))}
      </div>

      {mode && (
        <div className="crm-assist__panel" aria-live="polite">
          <button className="crm-assist__close" onClick={close} aria-label="Fechar o assistente">
            <X size={13} />
          </button>
          {busy && <p className="crm-muted crm-assist__wait">{busy === 'update' ? 'Lendo a conversa para sugerir atualizações…' : 'Lendo a conversa…'}</p>}
          {error && !busy && <p className="crm-field__error">{error}</p>}

          {!busy && !error && mode === 'summary' && summary && (
            <div className="crm-assist__summary">
              {summary.summary
                .split('\n')
                .filter((l) => l.trim())
                .map((l, i) => (
                  <p key={i}>{l}</p>
                ))}
              <p className="crm-assist__wants">
                <b>O cliente quer:</b> {summary.wants}
                <span className={`crm-assist__mood is-${summary.mood.replace(' ', '-')}`}>{summary.mood}</span>
              </p>
            </div>
          )}

          {!busy && !error && mode === 'replies' && replies && (
            <div className="crm-assist__replies">
              {replies.length === 0 && <p className="crm-muted">Sem sugestões desta vez.</p>}
              {replies.map((r, i) => (
                <div key={i} className="crm-assist__reply">
                  <p>{r}</p>
                  <button className="glass-btn" onClick={() => onDraft(r)}>
                    Usar e editar
                  </button>
                </div>
              ))}
              <small className="crm-muted">O texto vai para a caixa de mensagem. Nada é enviado sem o seu clique.</small>
            </div>
          )}

          {!busy && !error && mode === 'update' && update && (
            <div className="crm-assist__suggestions">
              {update.suggestions.length === 0 && <p className="crm-muted">Nada novo para atualizar a partir desta conversa.</p>}
              {update.suggestions.length > 0 && (
                <small className="crm-muted">{update.deal ? <>Na negociação “{update.deal.name}”:</> : 'O cliente não tem negociação aberta.'}</small>
              )}
              {update.suggestions.map((s) => {
                const st = done[s.id]
                if (st === 'ignored') return null
                return (
                  <div key={s.id} className={`crm-assist__card ${st === 'applied' ? 'is-done' : ''}`}>
                    <div>
                      <b>{s.label}</b>
                      {s.reason && <small>{s.reason}</small>}
                    </div>
                    {st === 'applied' ? (
                      <span className="crm-assist__ok">
                        <Check size={13} /> Aplicado
                      </span>
                    ) : (
                      <span className="crm-assist__actions">
                        <button className="glass-btn glass-btn--primary" onClick={() => apply(s)} disabled={st === 'busy'}>
                          {st === 'busy' ? <Loader2 size={13} className="crm-spin" /> : <Check size={13} />} Aplicar
                        </button>
                        <button className="glass-btn" onClick={() => setDone((d) => ({ ...d, [s.id]: 'ignored' }))} disabled={st === 'busy'}>
                          Ignorar
                        </button>
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
          {!busy && !error && <small className="crm-assist__note">Feito pelo Assistente GapCore (IA). Confira antes de usar.</small>}
        </div>
      )}
    </div>
  )
}
