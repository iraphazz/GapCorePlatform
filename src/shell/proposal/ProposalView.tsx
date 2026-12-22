import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { CheckCircle2, FileX, Loader2, Printer, ThumbsDown, XCircle } from 'lucide-react'
import { ApiError } from '@/core/api'
import { useRouteParam } from '@/core/router'
import { proposals, type PublicProposal } from '@/modules/crm/api'
import { ProposalDocument } from '@/modules/crm/Proposals'
import '@/modules/crm/crm.css'
import '@/modules/crm/crm-ext.css'

type Load = { state: 'loading' } | { state: 'invalid'; message: string } | { state: 'ready'; p: PublicProposal }

const brDate = (d: string) => d.split('-').reverse().join('/')

/**
 * `#/proposta/<token>`: the client opens the proposal without signing in,
 * accepts (name, e-mail or CPF, agreeing to it) or declines with a reason,
 * and can save it as PDF (the browser's print).
 */
export default function ProposalView() {
  const token = useRouteParam()
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [mode, setMode] = useState<'accept' | 'decline' | null>(null)
  const [name, setName] = useState('')
  const [doc, setDoc] = useState('')
  const [terms, setTerms] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [answered, setAnswered] = useState<'accepted' | 'declined' | null>(null)

  useEffect(() => {
    let live = true
    window.scrollTo(0, 0)
    proposals
      .open(token)
      .then((p) => {
        if (!live) return
        setLoad({ state: 'ready', p })
        document.title = `Proposta nº ${p.number} — ${p.company.tradeName || p.company.name}`
      })
      .catch(
        (err) =>
          live &&
          setLoad({
            state: 'invalid',
            message:
              err instanceof ApiError && err.code !== 'offline'
                ? 'Não encontramos esta proposta. O link pode estar incompleto ou ter sido trocado por um novo. Peça o link de novo a quem enviou.'
                : 'Não foi possível abrir a proposta agora. Verifique sua internet e tente de novo.',
          }),
      )
    return () => {
      live = false
      document.title = 'GapCore'
    }
  }, [token])

  const answer = async (accept: boolean) => {
    setBusy(true)
    setError('')
    try {
      const p = await proposals.answer(token, accept ? { accept, name, document: doc, terms } : { accept, reason })
      setLoad({ state: 'ready', p })
      setAnswered(accept ? 'accepted' : 'declined')
      setMode(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Algo deu errado. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  if (load.state === 'loading')
    return (
      <div className="pv">
        <div className="pv__center">
          <Loader2 className="crm-spin" /> Abrindo a proposta…
        </div>
      </div>
    )

  if (load.state === 'invalid')
    return (
      <div className="pv">
        <div className="pv__center">
          <div className="pv__card glass">
            <span className="pv__icon">
              <FileX size={22} />
            </span>
            <h1>Proposta indisponível</h1>
            <p>{load.message}</p>
          </div>
        </div>
      </div>
    )

  const p = load.p
  const company = p.company.tradeName || p.company.name
  const open = p.status === 'sent' || p.status === 'viewed'

  return (
    <div className="pv">
      <motion.div className="pv__wrap" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
        <div className="pv__bar">
          <span className="pv__from">Proposta de {company}</span>
          <button className="glass-btn" onClick={() => window.print()}>
            <Printer size={15} /> Baixar PDF
          </button>
        </div>

        {answered === 'accepted' && (
          <p className="pv__banner is-ok">
            <CheckCircle2 size={18} /> Proposta aceita! {company} já foi avisada e vai entrar em contato. Você pode baixar uma cópia em PDF.
          </p>
        )}
        {answered === 'declined' && (
          <p className="pv__banner">
            <ThumbsDown size={18} /> Resposta enviada. Obrigado por avisar, {company} já sabe.
          </p>
        )}
        {!answered && p.status === 'expired' && (
          <p className="pv__banner is-no">
            <XCircle size={18} /> Esta proposta venceu em {brDate(p.validUntil)}. Para uma nova, fale com {company}.
          </p>
        )}
        {!answered && p.status === 'accepted' && (
          <p className="pv__banner is-ok">
            <CheckCircle2 size={18} /> Esta proposta já foi aceita.
          </p>
        )}
        {!answered && p.status === 'declined' && <p className="pv__banner">Esta proposta foi recusada.</p>}

        <ProposalDocument p={p} company={p.company} />

        {open && (
          <section className="pv__answer glass">
            {mode === null && (
              <>
                <h2>O que você achou?</h2>
                <p>Válida até {brDate(p.validUntil)}.</p>
                <div className="pv__choices">
                  <button className="glass-btn glass-btn--primary" onClick={() => setMode('accept')}>
                    <CheckCircle2 size={16} /> Aceitar proposta
                  </button>
                  <button className="glass-btn" onClick={() => setMode('decline')}>
                    Recusar
                  </button>
                </div>
              </>
            )}
            {mode === 'accept' && (
              <form
                className="pv__form"
                onSubmit={(e) => {
                  e.preventDefault()
                  answer(true)
                }}
              >
                <h2>Aceitar a proposta nº {p.number}</h2>
                <label>
                  Seu nome completo
                  <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={160} required />
                </label>
                <label>
                  Seu e-mail ou CPF
                  <input value={doc} onChange={(e) => setDoc(e.target.value)} autoComplete="email" maxLength={254} required />
                </label>
                <label className="pv__check">
                  <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                  Li e concordo com os itens, valores e condições desta proposta.
                </label>
                <small>Guardamos a data, a hora e o endereço de internet deste aceite.</small>
                {error && <p className="crm-field__error">{error}</p>}
                <div className="pv__choices">
                  <button className="glass-btn glass-btn--primary" type="submit" disabled={busy || !name.trim() || !doc.trim() || !terms}>
                    {busy ? <Loader2 size={15} className="crm-spin" /> : <CheckCircle2 size={15} />} Confirmar aceite de {brl(p.totalCents)}
                  </button>
                  <button className="glass-btn" type="button" onClick={() => (setMode(null), setError(''))}>
                    Voltar
                  </button>
                </div>
              </form>
            )}
            {mode === 'decline' && (
              <form
                className="pv__form"
                onSubmit={(e) => {
                  e.preventDefault()
                  answer(false)
                }}
              >
                <h2>Recusar a proposta</h2>
                <label>
                  Quer contar o motivo? (opcional)
                  <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} placeholder="Ex.: o prazo não atende, achei outro fornecedor…" />
                </label>
                {error && <p className="crm-field__error">{error}</p>}
                <div className="pv__choices">
                  <button className="glass-btn crm-btn-danger" type="submit" disabled={busy}>
                    {busy && <Loader2 size={15} className="crm-spin" />} Recusar proposta
                  </button>
                  <button className="glass-btn" type="button" onClick={() => (setMode(null), setError(''))}>
                    Voltar
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
        <p className="pv__foot">Proposta enviada pelo GapCore</p>
      </motion.div>
    </div>
  )
}

const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
