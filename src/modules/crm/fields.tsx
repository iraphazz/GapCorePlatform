import { useEffect, useId, useRef, useState } from 'react'
import { Building2, Loader2, Search, UserRound, X } from 'lucide-react'
import { crm, formatPhone, type Bootstrap, type CustomField, type CustomValues, type Ref } from './api'
import { DateField, Input, MoneyInput, Select, TextArea, useDebounced } from './ui'

/**
 * Campos personalizados de um registro. Each field saves on its own when the
 * person leaves it (or right away for lists, dates and yes/no).
 */
export function CustomFields({
  boot,
  entity,
  values,
  onSave,
  title = 'Mais informações',
}: {
  boot: Bootstrap
  entity: CustomField['entity']
  values: CustomValues | undefined
  onSave: (patch: CustomValues) => void
  title?: string
}) {
  const defs = boot.fields.filter((f) => f.entity === entity)
  const [draft, setDraft] = useState<CustomValues>({})
  useEffect(() => setDraft(values ?? {}), [values])
  if (defs.length === 0) return null

  const cur = (k: string) => (values ?? {})[k] ?? null
  const commit = (k: string, v: CustomValues[string]) => {
    const empty = v === '' || v === null || v === undefined
    if ((empty && cur(k) === null) || v === cur(k)) return
    onSave({ [k]: empty ? null : v })
  }
  const set = (k: string, v: CustomValues[string]) => setDraft((d) => ({ ...d, [k]: v }))

  return (
    <section className="crm-sec">
      <h4 className="crm-sec__title">{title}</h4>
      <div className="crm-cf">
        {defs.map((f) => {
          const v = draft[f.key]
          switch (f.type) {
            case 'long_text':
              return (
                <div key={f.id} className="crm-cf__wide" onBlur={() => commit(f.key, (v as string) ?? '')}>
                  <TextArea label={f.label} value={(v as string) ?? ''} onChange={(x) => set(f.key, x)} rows={2} />
                </div>
              )
            case 'number':
              return (
                <Input
                  key={f.id}
                  label={f.label}
                  inputMode="decimal"
                  value={v === null || v === undefined ? '' : String(v).replace('.', ',')}
                  onChange={(x) => set(f.key, x.replace(/[^\d,.-]/g, ''))}
                  onBlur={() => {
                    const raw = String(draft[f.key] ?? '').replace(/\./g, '').replace(',', '.')
                    commit(f.key, raw === '' ? null : Number.isFinite(Number(raw)) ? Number(raw) : null)
                  }}
                />
              )
            case 'money':
              return (
                <div key={f.id} onBlur={() => commit(f.key, typeof v === 'number' && v > 0 ? v : null)}>
                  <MoneyInput label={f.label} cents={typeof v === 'number' ? v : 0} onChange={(c) => set(f.key, c)} />
                </div>
              )
            case 'date':
              return <DateField key={f.id} label={f.label} value={(v as string) ?? ''} onChange={(x) => (set(f.key, x), commit(f.key, x))} />
            case 'select':
              return (
                <Select
                  key={f.id}
                  label={f.label}
                  value={(v as string) ?? ''}
                  empty="—"
                  onChange={(x) => (set(f.key, x), commit(f.key, x))}
                  options={f.options.map((o) => ({ value: o, label: o }))}
                />
              )
            case 'boolean':
              return (
                <Select
                  key={f.id}
                  label={f.label}
                  value={v === true ? 'sim' : v === false ? 'nao' : ''}
                  empty="—"
                  onChange={(x) => {
                    const b = x === 'sim' ? true : x === 'nao' ? false : null
                    set(f.key, b)
                    commit(f.key, b)
                  }}
                  options={[
                    { value: 'sim', label: 'Sim' },
                    { value: 'nao', label: 'Não' },
                  ]}
                />
              )
            default:
              return <Input key={f.id} label={f.label} value={(v as string) ?? ''} onChange={(x) => set(f.key, x)} onBlur={() => commit(f.key, ((draft[f.key] as string) ?? '').trim())} />
          }
        })}
      </div>
    </section>
  )
}

/** Shows a custom value as text (lists, exports, cards). */
export function customText(f: CustomField, v: CustomValues[string]) {
  if (v === null || v === undefined || v === '') return ''
  if (f.type === 'boolean') return v ? 'Sim' : 'Não'
  if (f.type === 'money') return (Number(v) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  if (f.type === 'date') return new Date(`${v}T12:00:00`).toLocaleDateString('pt-BR')
  if (f.type === 'number') return Number(v).toLocaleString('pt-BR')
  return String(v)
}

/**
 * Escolher um contato ou empresa, buscando por nome, telefone, e-mail ou CNPJ.
 * Works with thousands of records (search on the server).
 */
export function EntityPicker({
  kind,
  label,
  value,
  onChange,
  placeholder,
  emptyLabel = 'Nenhum',
}: {
  kind: 'contacts' | 'organizations'
  label: string
  value: Ref | null
  onChange: (r: Ref | null) => void
  placeholder?: string
  emptyLabel?: string
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const dq = useDebounced(q, 200)
  const [list, setList] = useState<{ id: string; name: string; sub: string }[] | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setList(null)
    const p =
      kind === 'contacts'
        ? crm.contacts(dq, { limit: 20 }).then((r) => r.map((c) => ({ id: c.id, name: c.name, sub: [c.phone && formatPhone(c.phone), c.organization?.name].filter(Boolean).join(' · ') })))
        : crm.organizations(dq, { limit: 20 }).then((r) => r.map((o) => ({ id: o.id, name: o.name, sub: [o.city, o.state].filter(Boolean).join('/') })))
    p.then(setList).catch(() => setList([]))
  }, [open, dq, kind])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !boxRef.current?.contains(e.target as Node) && setOpen(false)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])

  const Icon = kind === 'contacts' ? UserRound : Building2
  return (
    <div className="crm-field crm-picker" ref={boxRef}>
      <label htmlFor={id}>{label}</label>
      {open ? (
        <div className="crm-field__box">
          <Search size={14} className="crm-field__icon" />
          <input
            id={id}
            autoFocus
            value={q}
            placeholder={placeholder ?? (kind === 'contacts' ? 'Nome, telefone ou e-mail' : 'Nome ou CNPJ')}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setOpen(false))}
          />
        </div>
      ) : (
        <button id={id} type="button" className="crm-picker__value" onClick={() => (setQ(''), setOpen(true))}>
          <Icon size={14} />
          <span>{value?.name ?? emptyLabel}</span>
          {value && (
            <span
              role="button"
              tabIndex={0}
              className="crm-picker__clear"
              aria-label="Remover"
              onClick={(e) => {
                e.stopPropagation()
                onChange(null)
              }}
            >
              <X size={13} />
            </span>
          )}
        </button>
      )}
      {open && (
        <div className="crm-picker__menu glass glass--strong" role="listbox">
          {list === null && (
            <p className="crm-muted">
              <Loader2 size={13} className="crm-spin" /> Buscando…
            </p>
          )}
          {list?.length === 0 && <p className="crm-muted">Nada encontrado.</p>}
          {list?.map((r) => (
            <button
              key={r.id}
              type="button"
              role="option"
              aria-selected={r.id === value?.id}
              onClick={() => {
                onChange({ id: r.id, name: r.name })
                setOpen(false)
              }}
            >
              <b>{r.name}</b>
              {r.sub && <small>{r.sub}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
