import { useEffect, useState } from 'react'
import { Check, Loader2, Package, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useShell } from '@/core/shell'
import { brlCents, crm, type Deal, type DealItem, type Product } from './api'
import { errMessage, Input, Modal, MoneyInput, TextArea } from './ui'

const total = (it: DealItem) => Math.max(Math.round(it.quantity * it.unitPriceCents) - it.discountCents, 0)

/** Produtos e serviços de uma negociação. With items, the deal's value is their sum. */
export function DealItems({ deal, onChanged }: { deal: Deal; onChanged: (d: Deal) => void }) {
  const [items, setItems] = useState<DealItem[] | null>(null)
  const [catalog, setCatalog] = useState<Product[]>([])
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<DealItem[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setItems(null)
    crm
      .dealItems(deal.id)
      .then(setItems)
      .catch(() => setItems([]))
  }, [deal.id])

  const start = () => {
    setDraft(items?.length ? items.map((x) => ({ ...x })) : [])
    setEditing(true)
    crm
      .products('', true)
      .then(setCatalog)
      .catch(() => {})
  }
  const add = (p?: Product) => setDraft((d) => [...d, { productId: p?.id, name: p?.name ?? '', quantity: 1, unitPriceCents: p?.priceCents ?? 0, discountCents: 0 }])
  const upd = (i: number, patch: Partial<DealItem>) => setDraft((d) => d.map((x, j) => (j === i ? { ...x, ...patch } : x)))

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      const r = await crm.setDealItems(
        deal.id,
        draft.filter((x) => x.name.trim()),
      )
      setItems(r.items)
      onChanged(r.deal)
      setEditing(false)
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const sum = (items ?? []).reduce((n, x) => n + total(x), 0)
  const draftSum = draft.reduce((n, x) => n + total(x), 0)
  const disabled = deal.status !== 'open'

  return (
    <section className="crm-sec">
      <h4 className="crm-sec__title">
        <Package size={14} /> Produtos e serviços
        <span className="crm-grow" />
        {!editing && !disabled && (
          <button className="glass-btn crm-sec__btn" onClick={start}>
            {items?.length ? (
              <>
                <Pencil size={12} /> Editar
              </>
            ) : (
              <>
                <Plus size={13} /> Adicionar
              </>
            )}
          </button>
        )}
      </h4>
      {!editing && items && items.length === 0 && <p className="crm-hint">Coloque o que o cliente vai comprar: o valor da negociação é calculado sozinho.</p>}
      {!editing && items && items.length > 0 && (
        <div className="crm-items">
          {items.map((it) => (
            <div key={it.id} className="crm-items__row">
              <span>
                <b>{it.name}</b>
                <small>
                  {it.quantity.toLocaleString('pt-BR')} × {brlCents(it.unitPriceCents)}
                  {it.discountCents > 0 && ` − ${brlCents(it.discountCents)} desconto`}
                </small>
              </span>
              <b>{brlCents(total(it))}</b>
            </div>
          ))}
          <div className="crm-items__total">
            <span>Total</span>
            <b>{brlCents(sum)}</b>
          </div>
        </div>
      )}
      {editing && (
        <div className="crm-items crm-items--edit">
          {catalog.length > 0 && (
            <div className="crm-chips crm-items__catalog">
              {catalog.map((p) => (
                <button key={p.id} type="button" className="crm-chip" onClick={() => add(p)} title={`Adicionar ${p.name}`}>
                  <Plus size={12} /> {p.name} · {brlCents(p.priceCents)}
                </button>
              ))}
            </div>
          )}
          {draft.map((it, i) => (
            <div key={i} className="crm-items__edit">
              <Input label="Item" value={it.name} onChange={(v) => upd(i, { name: v })} placeholder="Produto ou serviço" />
              <Input
                label="Qtd."
                inputMode="decimal"
                value={String(it.quantity).replace('.', ',')}
                onChange={(v) => upd(i, { quantity: Number(v.replace(',', '.').replace(/[^\d.]/g, '')) || 0 })}
              />
              <MoneyInput label="Preço unit." cents={it.unitPriceCents} onChange={(c) => upd(i, { unitPriceCents: c })} />
              <MoneyInput label="Desconto" cents={it.discountCents} onChange={(c) => upd(i, { discountCents: c })} />
              <button className="glass-btn glass-btn--icon crm-items__del" onClick={() => setDraft((d) => d.filter((_, j) => j !== i))} aria-label="Remover item">
                <X size={14} />
              </button>
            </div>
          ))}
          <button className="crm-link" onClick={() => add()}>
            <Plus size={12} /> Item avulso
          </button>
          <div className="crm-items__total">
            <span>Total</span>
            <b>{brlCents(draftSum)}</b>
          </div>
          {error && <p className="crm-alert">{error}</p>}
          <div className="crm-items__actions">
            <button className="glass-btn" onClick={() => setEditing(false)}>
              Cancelar
            </button>
            <button className="glass-btn glass-btn--primary" disabled={busy} onClick={save}>
              {busy ? <Loader2 size={14} className="crm-spin" /> : <Check size={14} />} Salvar itens
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

/** Catálogo de produtos e serviços (Configurações). */
export function ProductCatalog() {
  const { toast } = useShell()
  const [list, setList] = useState<Product[] | null>(null)
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const load = () =>
    crm
      .products()
      .then(setList)
      .catch((err) => toast(errMessage(err)))
  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="crm-set__box">
      <div className="crm-set__head">
        <p className="crm-muted">O que sua empresa vende. Na negociação, é só tocar para adicionar.</p>
        <button className="glass-btn glass-btn--primary" onClick={() => setEditing('new')}>
          <Plus size={14} /> Novo produto
        </button>
      </div>
      {list?.length === 0 && <p className="crm-hint">Nenhum produto cadastrado ainda.</p>}
      {list?.map((p) => (
        <div key={p.id} className={`crm-set__item ${p.active ? '' : 'is-off'}`}>
          <Package size={14} />
          <span className="crm-set__name">
            <b>{p.name}</b>
            <small>
              {[p.code, brlCents(p.priceCents), !p.active && 'inativo'].filter(Boolean).join(' · ')}
            </small>
          </span>
          <button className="glass-btn glass-btn--icon" onClick={() => setEditing(p)} aria-label={`Editar ${p.name}`}>
            <Pencil size={13} />
          </button>
          <button
            className="glass-btn glass-btn--icon"
            aria-label={`Excluir ${p.name}`}
            onClick={async () => {
              try {
                await crm.deleteProduct(p.id)
                setList((l) => l?.filter((x) => x.id !== p.id) ?? null)
                toast(`“${p.name}” removido do catálogo`, { icon: Trash2 })
              } catch (err) {
                toast(errMessage(err))
              }
            }}
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <ProductDialog product={editing} onClose={() => setEditing(null)} onSaved={load} />
    </div>
  )
}

function ProductDialog({ product, onClose, onSaved }: { product: Product | 'new' | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [desc, setDesc] = useState('')
  const [price, setPrice] = useState(0)
  const [active, setActive] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const p = product && product !== 'new' ? product : null
    setName(p?.name ?? '')
    setCode(p?.code ?? '')
    setDesc(p?.description ?? '')
    setPrice(p?.priceCents ?? 0)
    setActive(p?.active ?? true)
    setError('')
  }, [product])
  const save = async () => {
    setBusy(true)
    setError('')
    try {
      const body = { name, code, description: desc, priceCents: price, active }
      if (product === 'new') await crm.createProduct(body)
      else if (product) await crm.updateProduct(product.id, body)
      onSaved()
      onClose()
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open={!!product}
      onClose={onClose}
      backdropCloses={false}
      title={product === 'new' ? 'Novo produto ou serviço' : 'Editar produto'}
      footer={
        <>
          <button className="glass-btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="glass-btn glass-btn--primary" disabled={busy || !name.trim()} onClick={save}>
            {busy ? <Loader2 size={14} className="crm-spin" /> : <Check size={14} />} Salvar
          </button>
        </>
      }
    >
      <div className="crm-form">
        <Input label="Nome" value={name} onChange={setName} autoFocus placeholder="Ex.: Plano mensal, Instalação, Consultoria" />
        <div className="crm-form__row">
          <MoneyInput label="Preço" cents={price} onChange={setPrice} />
          <Input label="Código (opcional)" value={code} onChange={setCode} />
        </div>
        <TextArea label="Descrição (opcional)" value={desc} onChange={setDesc} rows={2} />
        <label className={`crm-check ${active ? "is-on" : ""}`}>
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          <span className="crm-check__box">{active && <Check size={12} strokeWidth={3} />}</span> Ativo (aparece para escolher nas negociações)
        </label>
        {error && <p className="crm-alert">{error}</p>}
      </div>
    </Modal>
  )
}
