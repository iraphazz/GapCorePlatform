import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, FileText, Loader2, Mail, MessageCircle, Plus, Printer, Trash2, Trophy } from 'lucide-react'
import { useShell } from '@/core/shell'
import {
  brlCents,
  formatCnpj,
  formatPhone,
  PROPOSAL_STATUS,
  proposals as api,
  type Bootstrap,
  type CompanyProfile,
  type Deal,
  type Proposal,
} from './api'
import { DateField, errMessage, Modal, Select, TextArea } from './ui'

const brDate = (d: string) => (d ? d.split('-').reverse().join('/') : '')
const qty = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })
/** 52998224725 → 529.982.247-25 (an e-mail stays as typed). */
const docLabel = (d: string) => (/^\d{11}$/.test(d) ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : d)

export const STATUS_CHIP: Record<Proposal['status'], string> = {
  draft: '',
  sent: 'chip--brand',
  viewed: 'chip--brand',
  accepted: 'chip--up',
  declined: 'chip--down',
  expired: 'chip--down',
}

/** The proposal as a document: what the client sees and what prints as PDF. */
export function ProposalDocument({ p, company }: { p: Proposal; company: CompanyProfile }) {
  const name = company.tradeName || company.name
  const discounts = p.items.some((i) => i.discountCents > 0)
  return (
    <article className="proposal-doc">
      <header className="proposal-doc__head">
        {company.logo && <img className="proposal-doc__logo" src={company.logo} alt={`Logo de ${name}`} />}
        <div>
          <h2>{name}</h2>
          <p>
            {[company.legalName && company.legalName !== name ? company.legalName : '', company.cnpj ? `CNPJ ${formatCnpj(company.cnpj)}` : '']
              .filter(Boolean)
              .join(' · ')}
          </p>
          <p>{[company.address, company.phone ? formatPhone(company.phone) : '', company.email, company.website].filter(Boolean).join(' · ')}</p>
        </div>
      </header>

      <div className="proposal-doc__meta">
        <div>
          <small>Proposta</small>
          <b>nº {p.number}</b>
        </div>
        <div>
          <small>Emitida em</small>
          <b>{new Date(p.createdAt).toLocaleDateString('pt-BR')}</b>
        </div>
        <div>
          <small>Válida até</small>
          <b>{brDate(p.validUntil)}</b>
        </div>
        <div>
          <small>Para</small>
          <b>{p.clientName}</b>
        </div>
      </div>

      <h3 className="proposal-doc__title">{p.title}</h3>

      <table className="proposal-doc__items">
        <thead>
          <tr>
            <th>Item</th>
            <th>Qtd.</th>
            <th>Valor unitário</th>
            {discounts && <th>Desconto</th>}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {p.items.map((it, i) => (
            <tr key={i}>
              <td>
                {it.name}
                {it.description && <small>{it.description}</small>}
                <span className="proposal-doc__mobile">
                  {qty(it.quantity)} × {brlCents(it.unitPriceCents)}
                  {it.discountCents > 0 && ` − ${brlCents(it.discountCents)}`}
                </span>
              </td>
              <td>{qty(it.quantity)}</td>
              <td>{brlCents(it.unitPriceCents)}</td>
              {discounts && <td>{it.discountCents ? `− ${brlCents(it.discountCents)}` : '—'}</td>}
              <td>{brlCents(it.totalCents)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={discounts ? 4 : 3}>Total</td>
            <td>{brlCents(p.totalCents)}</td>
          </tr>
        </tfoot>
      </table>

      {p.paymentTerms && (
        <section className="proposal-doc__sec">
          <h4>Condições de pagamento</h4>
          <p>{p.paymentTerms}</p>
        </section>
      )}
      {p.notes && (
        <section className="proposal-doc__sec">
          <h4>Observações</h4>
          <p>{p.notes}</p>
        </section>
      )}
      {p.status === 'accepted' && p.acceptedAt && (
        <p className="proposal-doc__stamp is-ok">
          <Check size={14} /> Aceita por {p.acceptedName}
          {p.acceptedDoc && ` (${docLabel(p.acceptedDoc)})`} em {new Date(p.acceptedAt).toLocaleString('pt-BR')}
        </p>
      )}
      {p.status === 'declined' && (
        <p className="proposal-doc__stamp is-no">
          Recusada{p.declinedAt && ` em ${new Date(p.declinedAt).toLocaleDateString('pt-BR')}`}
          {p.declineReason && `: “${p.declineReason}”`}
        </p>
      )}
    </article>
  )
}

/** "Propostas" inside the negotiation. */
export function DealProposals({ deal, boot, onWin, onChanged }: { deal: Deal; boot: Bootstrap; onWin: (d: Deal) => void; onChanged: () => void }) {
  const { toast } = useShell()
  const [list, setList] = useState<Proposal[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [open, setOpen] = useState<Proposal | null>(null)

  const load = useCallback(() => {
    api
      .list(deal.id)
      .then(setList)
      .catch(() => setList([]))
  }, [deal.id])
  useEffect(load, [load])

  return (
    <section className="crm-sec" data-tour="deal-proposals">
      <h4 className="crm-sec__title">
        <FileText size={14} /> Propostas
        <span className="crm-grow" />
        {deal.status !== 'lost' && (
          <button className="glass-btn" onClick={() => setCreating(true)}>
            <Plus size={14} /> Gerar proposta
          </button>
        )}
      </h4>
      {list === null && <Loader2 size={14} className="crm-spin" />}
      {list?.length === 0 && <p className="crm-muted crm-hint">Transforme os produtos e o valor desta negociação num documento que o cliente aceita pelo link.</p>}
      <div className="crm-props">
        {list?.map((p) => (
          <button
            key={p.id}
            className="crm-props__item"
            onClick={() =>
              api
                .get(p.id)
                .then(setOpen)
                .catch((err) => toast(errMessage(err)))
            }
          >
            <span>
              <b>Proposta nº {p.number}</b>
              <small>
                {brlCents(p.totalCents)} · válida até {brDate(p.validUntil)}
              </small>
            </span>
            <span className={`chip ${STATUS_CHIP[p.status]}`}>{PROPOSAL_STATUS[p.status]}</span>
          </button>
        ))}
      </div>
      <NewProposalDialog
        open={creating}
        deal={deal}
        onClose={() => setCreating(false)}
        onCreated={(p) => {
          setCreating(false)
          load()
          onChanged()
          setOpen(p)
          toast(`Proposta nº ${p.number} criada`, { tone: 'success', icon: FileText })
        }}
      />
      <ProposalModal
        proposal={open}
        deal={deal}
        boot={boot}
        onClose={() => setOpen(null)}
        onChanged={(p) => {
          load()
          onChanged()
          if (p) setOpen(p)
          else setOpen(null)
        }}
        onWin={() => {
          setOpen(null)
          onWin(deal)
        }}
      />
    </section>
  )
}

function NewProposalDialog({ open, deal, onClose, onCreated }: { open: boolean; deal: Deal; onClose: () => void; onCreated: (p: Proposal) => void }) {
  const [days, setDays] = useState('7')
  const [terms, setTerms] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (open) {
      setDays('7')
      setError('')
    }
  }, [open])
  const create = async () => {
    setBusy(true)
    setError('')
    try {
      onCreated(await api.create(deal.id, { validDays: Number(days), paymentTerms: terms, notes }))
      setTerms('')
      setNotes('')
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropCloses={false}
      title="Gerar proposta"
      subtitle={
        deal.products > 0
          ? `Os ${deal.products} ${deal.products === 1 ? 'produto' : 'produtos'} e os valores da negociação vão para a proposta.`
          : `Sem produtos na negociação: a proposta leva “${deal.title}” por ${brlCents(deal.valueCents)}.`
      }
      footer={
        <>
          <button className="glass-btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="glass-btn glass-btn--primary" onClick={create} disabled={busy}>
            {busy ? <Loader2 size={14} className="crm-spin" /> : <FileText size={14} />} Gerar
          </button>
        </>
      }
    >
      <div className="crm-form">
        <Select
          label="Validade"
          empty={null}
          value={days}
          onChange={setDays}
          options={[
            { value: '3', label: '3 dias' },
            { value: '7', label: '7 dias' },
            { value: '15', label: '15 dias' },
            { value: '30', label: '30 dias' },
            { value: '60', label: '60 dias' },
          ]}
        />
        <TextArea label="Condições de pagamento" value={terms} onChange={setTerms} placeholder="Ex.: 50% na assinatura e 50% na entrega. Pix ou boleto." />
        <TextArea label="Observações" value={notes} onChange={setNotes} placeholder="Prazo de entrega, o que está incluído, garantia…" />
        <p className="crm-field__hint">A proposta é uma cópia: mudar a negociação depois não altera o documento.</p>
        {error && <p className="crm-field__error">{error}</p>}
      </div>
    </Modal>
  )
}

function ProposalModal({
  proposal,
  deal,
  boot,
  onClose,
  onChanged,
  onWin,
}: {
  proposal: Proposal | null
  deal: Deal
  boot: Bootstrap
  onClose: () => void
  onChanged: (p: Proposal | null) => void
  onWin: () => void
}) {
  const { toast } = useShell()
  const [company, setCompany] = useState<CompanyProfile | null>(null)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState('')
  const [valid, setValid] = useState('')

  // A different proposal: fresh state. The same one reloaded keeps the link shown.
  const pid = proposal?.id
  useEffect(() => {
    if (!pid) return
    setLink('')
    api
      .profile()
      .then(setCompany)
      .catch((err) => toast(errMessage(err)))
  }, [pid, toast])
  const until = proposal?.validUntil ?? ''
  useEffect(() => {
    setValid(until)
  }, [until])

  if (!proposal) return <Modal open={false} onClose={onClose} title="">{null}</Modal>
  const p = proposal
  const answered = p.status === 'accepted' || p.status === 'declined'

  const send = async (channel: 'link' | 'whatsapp' | 'email') => {
    setBusy(channel)
    try {
      const r = await api.send(p.id, channel)
      setLink(r.link)
      if (r.warning) toast(r.warning)
      else if (channel === 'link') {
        await navigator.clipboard?.writeText(r.link).catch(() => {})
        toast('Link copiado. Cole no WhatsApp, e-mail ou onde quiser.', { tone: 'success', icon: Copy })
      } else toast(channel === 'whatsapp' ? 'Proposta enviada no WhatsApp' : 'Proposta enviada por e-mail', { tone: 'success' })
      onChanged(r.proposal)
    } catch (err) {
      toast(errMessage(err))
    } finally {
      setBusy('')
    }
  }

  const saveValid = async () => {
    setBusy('valid')
    try {
      onChanged(await api.update(p.id, { validUntil: valid }))
      toast('Validade salva', { tone: 'success' })
    } catch (err) {
      toast(errMessage(err))
    } finally {
      setBusy('')
    }
  }

  const remove = async () => {
    try {
      await api.remove(p.id)
      toast(`Rascunho nº ${p.number} excluído`, { icon: Trash2 })
      onChanged(null)
    } catch (err) {
      toast(errMessage(err))
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`Proposta nº ${p.number}`}
      subtitle={
        <>
          <span className={`chip ${STATUS_CHIP[p.status]}`}>{PROPOSAL_STATUS[p.status]}</span>
          {p.viewedAt && p.status !== 'accepted' && ` · aberta pelo cliente em ${new Date(p.viewedAt).toLocaleString('pt-BR')}`}
        </>
      }
      footer={
        <div className="crm-props__actions">
          {p.status === 'accepted' && deal.status === 'open' && (
            <button className="glass-btn crm-btn-won" onClick={onWin}>
              <Trophy size={14} /> Marcar venda
            </button>
          )}
          {!answered && p.status !== 'expired' && (
            <>
              {boot.whatsapp && deal.contact?.phone && (
                <button className="glass-btn glass-btn--primary" onClick={() => send('whatsapp')} disabled={!!busy}>
                  {busy === 'whatsapp' ? <Loader2 size={14} className="crm-spin" /> : <MessageCircle size={14} />} Enviar no WhatsApp
                </button>
              )}
              {boot.email && (p.clientEmail || deal.contact?.email) && (
                <button className="glass-btn" onClick={() => send('email')} disabled={!!busy}>
                  {busy === 'email' ? <Loader2 size={14} className="crm-spin" /> : <Mail size={14} />} Enviar por e-mail
                </button>
              )}
            </>
          )}
          {p.status !== 'expired' && (
            <button className="glass-btn" onClick={() => send('link')} disabled={!!busy} title={p.hasLink ? 'Gera um link novo; o anterior para de funcionar.' : undefined}>
              {busy === 'link' ? <Loader2 size={14} className="crm-spin" /> : <Copy size={14} />} {p.hasLink ? 'Copiar link novo' : 'Copiar link'}
            </button>
          )}
          <button className="glass-btn" onClick={() => window.print()} disabled={!company}>
            <Printer size={14} /> Baixar PDF
          </button>
          {p.status === 'draft' && (
            <button className="glass-btn glass-btn--icon" onClick={remove} aria-label="Excluir rascunho" title="Excluir rascunho">
              <Trash2 size={14} />
            </button>
          )}
        </div>
      }
    >
      {link && (
        <p className="crm-props__link">
          Link do cliente: <a href={link} target="_blank" rel="noreferrer">{link}</a>
        </p>
      )}
      {!answered && (
        <div className="crm-props__valid">
          <DateField label="Válida até" value={valid} onChange={setValid} clearable={false} />
          {valid !== p.validUntil && (
            <button className="glass-btn" onClick={saveValid} disabled={busy === 'valid'}>
              <Check size={14} /> Salvar validade
            </button>
          )}
          {p.status === 'expired' && <p className="crm-field__error">Venceu. Escolha uma nova data para enviar de novo.</p>}
        </div>
      )}
      {company ? <ProposalDocument p={p} company={company} /> : <Loader2 className="crm-spin" />}
      {!company?.cnpj && !company?.logo && boot.seesAll && (
        <p className="crm-hint">Dica: coloque o logo, a razão social e o CNPJ em Configurações → Empresa para a proposta sair completa.</p>
      )}
    </Modal>
  )
}
