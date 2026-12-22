import { useEffect, useState } from 'react'
import { Check, Loader2, Mail, RotateCcw, ThumbsDown, Trash2, Trophy, X } from 'lucide-react'
import { brlCents, crm, formatPhone, type Bootstrap, type Deal, type DealChange } from './api'
import { Chat } from './Chat'
import { CustomFields, EntityPicker } from './fields'
import { History } from './History'
import { DealItems } from './Products'
import { DealProposals } from './Proposals'
import { TaskList } from './Tasks'
import { ChipPicker, DateField, Drawer, errMessage, Modal, MoneyInput, ReachButtons, Select, Stars, TextArea } from './ui'

/** Negociação aberta no painel lateral: tudo editável, salva sozinho. */
export function DealPanel({
  dealId,
  boot,
  onClose,
  onChanged,
  onDelete,
  onLose,
  onWin,
}: {
  dealId: string | null
  boot: Bootstrap
  onClose: () => void
  onChanged: (d: Deal) => void
  onDelete: (d: Deal) => void
  onLose: (d: Deal) => void
  onWin: (d: Deal) => void
}) {
  const [deal, setDeal] = useState<Deal | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [title, setTitle] = useState('')
  const [value, setValue] = useState(0)
  const [rev, setRev] = useState(0)

  useEffect(() => {
    setDeal(null)
    setError('')
    if (!dealId) return
    crm
      .deal(dealId)
      .then((d) => {
        setDeal(d)
        setTitle(d.title)
        setValue(d.valueCents)
      })
      .catch((err) => setError(errMessage(err)))
  }, [dealId])

  const patch = async (c: DealChange) => {
    if (!deal) return
    setSaving('saving')
    setError('')
    try {
      const d = await crm.updateDeal(deal.id, c)
      setDeal(d)
      onChanged(d)
      setSaving('saved')
      setRev((r) => r + 1)
      window.setTimeout(() => setSaving('idle'), 1400)
    } catch (err) {
      setError(errMessage(err))
      setSaving('idle')
    }
  }

  const pipeline = boot.pipelines.find((p) => p.id === deal?.pipelineId) ?? boot.pipelines[0]
  const stageIdx = pipeline?.stages.findIndex((s) => s.id === deal?.stageId) ?? -1

  return (
    <Drawer open={!!dealId} onClose={onClose} label="Negociação">
      {!deal ? (
        <div className="crm-drawer__loading">{error || <Loader2 className="crm-spin" />}</div>
      ) : (
        <>
          <header className="crm-drawer__head">
            <div className="crm-drawer__titles">
              <span className={`chip ${deal.status === 'won' ? 'chip--up' : deal.status === 'lost' ? 'chip--down' : 'chip--brand'}`}>
                {deal.status === 'won' ? 'Vendida' : deal.status === 'lost' ? 'Perdida' : 'Em andamento'}
              </span>
              <input
                className="crm-drawer__title"
                value={title}
                aria-label="Nome da negociação"
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => title.trim() && title !== deal.title && patch({ title })}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
              <span className={`crm-saved is-${saving}`} aria-live="polite">
                {saving === 'saving' ? 'Salvando…' : saving === 'saved' ? (
                  <>
                    <Check size={12} /> Salvo
                  </>
                ) : ''}
              </span>
            </div>
            <button className="glass-btn glass-btn--icon" onClick={onClose} aria-label="Fechar">
              <X size={16} />
            </button>
          </header>

          {deal.status === 'open' && pipeline && (
            <div className="crm-stepper" role="group" aria-label="Etapa da negociação">
              {pipeline.stages.map((s, i) => (
                <button
                  key={s.id}
                  className={`${i < stageIdx ? 'is-done' : ''} ${i === stageIdx ? 'is-current' : ''}`}
                  onClick={() => s.id !== deal.stageId && patch({ stageId: s.id })}
                  title={i === stageIdx ? `Etapa atual: ${s.name}` : `Mover para ${s.name}`}
                >
                  <span>{s.name}</span>
                </button>
              ))}
            </div>
          )}

          <div className="crm-drawer__actions">
            {deal.status === 'open' ? (
              <>
                <button className="glass-btn crm-btn-won" onClick={() => onWin(deal)}>
                  <Trophy size={15} /> Marcar venda
                </button>
                <button className="glass-btn crm-btn-lost" onClick={() => onLose(deal)}>
                  <ThumbsDown size={15} /> Marcar perda
                </button>
              </>
            ) : (
              <button
                className="glass-btn"
                onClick={async () => {
                  try {
                    const d = await crm.reopen(deal.id)
                    setDeal(d)
                    onChanged(d)
                    setRev((r) => r + 1)
                  } catch (err) {
                    setError(errMessage(err))
                  }
                }}
              >
                <RotateCcw size={15} /> Reabrir negociação
              </button>
            )}
            <span className="crm-grow" />
            <ReachButtons phone={deal.contact?.phone} />
          </div>
          {deal.status === 'lost' && (deal.lossReason || deal.lostNote) && (
            <p className="crm-alert crm-alert--soft">
              Motivo da perda: <b>{deal.lossReason?.name ?? '—'}</b>
              {deal.lostNote && ` — “${deal.lostNote}”`}
            </p>
          )}
          {error && <p className="crm-alert">{error}</p>}

          <div className="crm-drawer__body">
            <section className="crm-sec">
              <h4 className="crm-sec__title">Valor e detalhes</h4>
              <div className="crm-form__row" onBlur={() => value !== deal.valueCents && patch({ valueCents: value })}>
                <MoneyInput label="Valor" cents={value} onChange={setValue} hint={deal.products > 0 ? 'Calculado pelos produtos abaixo' : undefined} />
                <DateField label="Previsão de fechamento" value={deal.expectedCloseOn ?? ''} onChange={(v) => patch({ expectedCloseOn: v })} />
              </div>
              <div className="crm-form__row">
                <Select label="Fonte" value={deal.source?.id ?? ''} onChange={(v) => patch({ sourceId: v })} options={boot.sources.map((s) => ({ value: s.id, label: s.name }))} />
                {boot.seesAll ? (
                  <Select
                    label="Responsável"
                    value={deal.owner?.id ?? ''}
                    empty={null}
                    onChange={(v) => patch({ ownerId: v })}
                    options={boot.users.map((u) => ({ value: u.id, label: u.name }))}
                  />
                ) : (
                  <div className="crm-field">
                    <span className="crm-field__label">Responsável</span>
                    <p className="crm-readonly">{deal.owner?.name ?? '—'}</p>
                  </div>
                )}
              </div>
              <div className="crm-form__row">
                <div className="crm-field">
                  <span className="crm-field__label">Qualificação</span>
                  <Stars value={deal.rating} onChange={(v) => patch({ rating: v })} size={20} />
                </div>
                {deal.status === 'open' && boot.pipelines.length > 1 && (
                  <Select
                    label="Funil"
                    value={deal.pipelineId}
                    empty={null}
                    onChange={(v) => {
                      const p = boot.pipelines.find((x) => x.id === v)
                      if (p && v !== deal.pipelineId) patch({ stageId: p.stages[0].id })
                    }}
                    options={boot.pipelines.map((p) => ({ value: p.id, label: p.name }))}
                  />
                )}
              </div>
            </section>

            {deal.status === 'open' && (
              <TaskList
                boot={boot}
                context={{ deal: { id: deal.id, name: deal.title }, contact: deal.contact ?? undefined }}
                filter={{ dealId: deal.id }}
                onChange={() => {
                  setRev((r) => r + 1)
                  crm.deal(deal.id).then((d) => (setDeal(d), onChanged(d))).catch(() => {})
                }}
              />
            )}

            <DealItems deal={deal} onChanged={(d) => (setDeal(d), setValue(d.valueCents), onChanged(d), setRev((r) => r + 1))} />
            <DealProposals deal={deal} boot={boot} onWin={onWin} onChanged={() => setRev((r) => r + 1)} />

            <section className="crm-sec">
              <h4 className="crm-sec__title">Cliente</h4>
              <div className="crm-form__row">
                <EntityPicker
                  kind="contacts"
                  label="Contato"
                  emptyLabel="Sem contato — escolher"
                  value={deal.contact ? { id: deal.contact.id, name: deal.contact.name } : null}
                  onChange={(r) => patch({ contactId: r?.id ?? '' })}
                />
                <EntityPicker
                  kind="organizations"
                  label="Empresa"
                  emptyLabel="Sem empresa — escolher"
                  value={deal.organization}
                  onChange={(r) => patch({ organizationId: r?.id ?? '' })}
                />
              </div>
              {deal.contact && (deal.contact.phone || deal.contact.email) && (
                <p className="crm-hint">
                  {deal.contact.phone && formatPhone(deal.contact.phone)}
                  {deal.contact.email && (
                    <>
                      {deal.contact.phone && ' · '}
                      <a href={`mailto:${deal.contact.email}`} className="crm-link">
                        <Mail size={11} /> {deal.contact.email}
                      </a>
                    </>
                  )}
                </p>
              )}
              <p className="crm-hint">Para editar telefone, e-mail e outros dados do cliente, use as abas Contatos e Empresas.</p>
            </section>

            <CustomFields boot={boot} entity="deal" values={deal.custom} onSave={(c) => patch({ custom: c })} />

            {deal.contact && (
              <Chat
                contactId={deal.contact.id}
                phone={deal.contact.phone}
                ai={boot.ai}
                dealId={deal.id}
                onApplied={() =>
                  crm
                    .deal(deal.id)
                    .then((d) => {
                      setDeal(d)
                      setTitle(d.title)
                      setValue(d.valueCents)
                      onChanged(d)
                      setRev((r) => r + 1)
                    })
                    .catch(() => {})
                }
              />
            )}
            <History entity="deals" id={deal.id} refreshKey={rev} me={boot.me} manager={boot.seesAll} />
          </div>

          <footer className="crm-drawer__foot">
            <small className="crm-muted">
              Criada em {new Date(deal.createdAt).toLocaleDateString('pt-BR')} · {brlCents(deal.valueCents)}
            </small>
            <button className="glass-btn crm-btn-danger" onClick={() => onDelete(deal)}>
              <Trash2 size={14} /> Excluir
            </button>
          </footer>
        </>
      )}
    </Drawer>
  )
}

/** "Marcar perda": pick a reason (one tap) and, optionally, a note. */
export function LoseDialog({
  deal,
  boot,
  onClose,
  onConfirm,
}: {
  deal: Deal | null
  boot: Bootstrap
  onClose: () => void
  onConfirm: (reasonId: string, note: string) => Promise<void>
}) {
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    setReason('')
    setNote('')
    setError('')
  }, [deal])

  return (
    <Modal
      open={!!deal}
      onClose={onClose}
      title="Marcar como perdida"
      subtitle={deal ? `“${deal.title}” — saber o motivo ajuda a vender mais da próxima vez.` : undefined}
      footer={
        <>
          <button className="glass-btn" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="glass-btn crm-btn-lost"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm(reason, note)
                onClose()
              } catch (err) {
                setError(errMessage(err))
              } finally {
                setBusy(false)
              }
            }}
          >
            <ThumbsDown size={15} /> Marcar perda
          </button>
        </>
      }
    >
      <div className="crm-form">
        <ChipPicker label="Por que não deu certo?" value={reason} onChange={setReason} options={boot.lossReasons.map((r) => ({ value: r.id, label: r.name }))} />
        <TextArea label="Quer anotar algo? (opcional)" value={note} onChange={setNote} placeholder="Ex.: achou caro, vai pensar até o mês que vem" />
        {error && <p className="crm-alert">{error}</p>}
      </div>
    </Modal>
  )
}
