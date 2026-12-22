import { useCallback, useEffect, useState } from 'react'
import { Briefcase, Building2, Check, Download, Loader2, Plus, Search, Sparkles, Trash2, UserRound, Users, X } from 'lucide-react'
import { useShell } from '@/core/shell'
import { GlassSelect } from '@/ui/GlassSelect'
import { EmptyState } from '@/ui/EmptyState'
import {
  brlShort,
  crm,
  digits,
  formatCnpj,
  formatPhone,
  type Bootstrap,
  type Contact,
  type ContactFields,
  type CustomValues,
  type Deal,
  type Organization,
  type OrganizationFields,
} from './api'
import { Card } from './Board'
import { Chat } from './Chat'
import { CustomFields, EntityPicker } from './fields'
import { History } from './History'
import { TaskList } from './Tasks'
import { Drawer, errMessage, Input, ReachButtons, useDebounced } from './ui'

type Kind = 'contacts' | 'organizations'
const PAGE = 50

/** Lista de Contatos ou Empresas, com busca e painel de edição. */
export function PeopleList({ kind, boot, onOpenDeal, onNewDeal }: { kind: Kind; boot: Bootstrap; onOpenDeal: (d: Deal) => void; onNewDeal: (c: Contact) => void }) {
  const [q, setQ] = useState('')
  const dq = useDebounced(q, 250)
  const [owner, setOwner] = useState('')
  const [rows, setRows] = useState<(Contact | Organization)[] | null>(null)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState<string | 'new' | null>(null)

  const fetchPage = useCallback(
    (offset: number) => {
      const o = { ownerId: owner || undefined, offset, limit: PAGE }
      return kind === 'contacts' ? crm.contacts(dq, o) : crm.organizations(dq, o)
    },
    [kind, dq, owner],
  )
  const load = useCallback(() => {
    setError('')
    fetchPage(0)
      .then((r) => {
        setRows(r)
        setMore(r.length === PAGE)
      })
      .catch((err) => setError(errMessage(err)))
  }, [fetchPage])
  useEffect(load, [load])
  const loadMore = () =>
    fetchPage(rows?.length ?? 0)
      .then((r) => {
        setRows((x) => [...(x ?? []), ...r.filter((n) => !x?.some((y) => y.id === n.id))])
        setMore(r.length === PAGE)
      })
      .catch((err) => setError(errMessage(err)))

  const isContacts = kind === 'contacts'
  const Icon = isContacts ? UserRound : Building2

  return (
    <div className="crm-people">
      <div className="crm-toolbar">
        <label className="crm-search">
          <Search size={15} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={isContacts ? 'Buscar por nome, telefone ou e-mail' : 'Buscar por nome, CNPJ ou telefone'}
            aria-label="Buscar"
          />
          {q && (
            <button onClick={() => setQ('')} aria-label="Limpar busca">
              <X size={14} />
            </button>
          )}
        </label>
        {boot.seesAll && (
          <GlassSelect
            value={owner}
            onChange={setOwner}
            aria-label="Responsável"
            options={[{ value: '', label: 'Todos os responsáveis' }, ...boot.users.map((u) => ({ value: u.id, label: u.id === boot.me ? `${u.name} (eu)` : u.name }))]}
          />
        )}
        <span className="crm-grow" />
        <a className="glass-btn" href={crm.exportUrl(kind)} download title="Baixar planilha (abre no Excel)">
          <Download size={14} /> Exportar
        </a>
        <button className="glass-btn glass-btn--primary" onClick={() => setOpen('new')} data-tour="people-new">
          <Plus size={15} /> {isContacts ? 'Novo contato' : 'Nova empresa'}
        </button>
      </div>

      {error && <p className="crm-alert">{error}</p>}
      {rows && rows.length === 0 ? (
        <div className="crm-people__empty">
          <EmptyState
            icon={isContacts ? Users : Building2}
            title={q ? 'Nada encontrado' : isContacts ? 'Nenhum contato ainda' : 'Nenhuma empresa ainda'}
            hint={
              q
                ? 'Tente outro nome, ou parte do telefone.'
                : isContacts
                  ? 'Os contatos aparecem aqui quando você cria uma negociação — ou cadastre um agora.'
                  : 'Cadastre pelo CNPJ: nome, endereço e telefone se preenchem sozinhos.'
            }
            action={
              !q && (
                <button className="glass-btn glass-btn--primary" onClick={() => setOpen('new')}>
                  <Plus size={15} /> {isContacts ? 'Novo contato' : 'Nova empresa'}
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className="crm-rows" role="list" data-tour="people-list">
          {(rows ?? []).map((r) => (
            <div key={r.id} role="listitem" tabIndex={0} className="crm-row" onClick={() => setOpen(r.id)} onKeyDown={(e) => e.key === 'Enter' && setOpen(r.id)}>
              <span className="crm-row__icon">
                <Icon size={16} />
              </span>
              <div className="crm-row__main">
                <b>{r.name}</b>
                <small>
                  {isContacts
                    ? [(r as Contact).jobTitle, (r as Contact).organization?.name].filter(Boolean).join(' · ') || (r as Contact).email || '—'
                    : [(r as Organization).cnpj && formatCnpj((r as Organization).cnpj), [(r as Organization).city, (r as Organization).state].filter(Boolean).join('/')]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                </small>
              </div>
              <span className="crm-row__phone">{r.phone ? formatPhone(r.phone) : ''}</span>
              <span className="crm-row__deals">
                {r.openDeals > 0 && (
                  <span className="chip chip--brand">
                    {r.openDeals} em andamento
                  </span>
                )}
              </span>
              <ReachButtons phone={r.phone} compact />
            </div>
          ))}
          {!rows && <div className="crm-muted crm-rows__loading">Carregando…</div>}
          {more && (
            <button className="glass-btn crm-rows__more" onClick={loadMore}>
              Carregar mais
            </button>
          )}
        </div>
      )}

      {isContacts ? (
        <ContactPanel boot={boot} id={open} onClose={() => setOpen(null)} onSaved={load} onOpenDeal={onOpenDeal} onNewDeal={onNewDeal} />
      ) : (
        <OrganizationPanel boot={boot} id={open} onClose={() => setOpen(null)} onSaved={load} onOpenDeal={onOpenDeal} onOpenContact={() => {}} />
      )}
    </div>
  )
}

/* ── Painéis ───────────────────────────────────────────────────────────── */

function useDeleteWithUndo(kind: Kind, onDone: () => void) {
  const { toast } = useShell()
  return async (id: string, name: string) => {
    await crm.trash(kind, id)
    onDone()
    toast(`“${name}” foi para a lixeira`, {
      icon: Trash2,
      action: {
        label: 'Desfazer',
        run: () => crm.restore(kind, id).then(onDone),
      },
    })
  }
}

function RelatedDeals({ filter, onOpenDeal }: { filter: { contactId?: string; organizationId?: string }; onOpenDeal: (d: Deal) => void }) {
  const [deals, setDeals] = useState<Deal[] | null>(null)
  useEffect(() => {
    crm.deals(filter).then(setDeals).catch(() => setDeals([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter.contactId, filter.organizationId])
  if (!deals) return null
  const total = deals.filter((d) => d.status === 'won').reduce((n, d) => n + d.valueCents, 0)
  return (
    <section className="crm-sec">
      <h4 className="crm-sec__title">
        Negociações {total > 0 && <span className="chip chip--up">{brlShort(total)} vendidos</span>}
      </h4>
      {deals.length === 0 ? <p className="crm-muted">Nenhuma negociação ainda.</p> : deals.map((d) => <Card key={d.id} deal={d} onOpen={() => onOpenDeal(d)} />)}
    </section>
  )
}

function PanelHead({ icon: Icon, title, saving, onClose }: { icon: typeof UserRound; title: string; saving: 'idle' | 'saving' | 'saved'; onClose: () => void }) {
  return (
    <header className="crm-drawer__head">
      <div className="crm-drawer__titles">
        <span className="crm-row__icon">
          <Icon size={16} />
        </span>
        <h2 className="crm-drawer__name">{title}</h2>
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
  )
}

/** Saves one field when the person leaves it (onBlur), only if it changed. */
function useAutosave<T>(save: (patch: Record<string, string | CustomValues>) => Promise<T>, after: (r: T) => void) {
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<{ field?: string; msg: string } | null>(null)
  const run = async (patch: Record<string, string | CustomValues>) => {
    setSaving('saving')
    setError(null)
    try {
      after(await save(patch))
      setSaving('saved')
      window.setTimeout(() => setSaving('idle'), 1400)
      return true
    } catch (err) {
      setSaving('idle')
      setError({ field: (err as { field?: string }).field, msg: errMessage(err) })
      return false
    }
  }
  return { saving, error, run }
}

function ContactPanel({
  boot,
  id,
  onClose,
  onSaved,
  onOpenDeal,
  onNewDeal,
}: {
  boot: Bootstrap
  id: string | 'new' | null
  onClose: () => void
  onSaved: () => void
  onOpenDeal: (d: Deal) => void
  onNewDeal: (c: Contact) => void
}) {
  const isNew = id === 'new'
  const [c, setC] = useState<Contact | null>(null)
  const [d, setD] = useState<Record<string, string>>({})
  const [org, setOrg] = useState<{ id: string; name: string } | null>(null)
  const [rev, setRev] = useState(0)
  const del = useDeleteWithUndo('contacts', () => {
    onSaved()
    onClose()
  })
  const auto = useAutosave(
    (p) => (isNew ? crm.createContact(p as ContactFields) : crm.updateContact(c!.id, p as ContactFields)),
    (r) => {
      setC(r)
      setRev((x) => x + 1)
      onSaved()
    },
  )

  useEffect(() => {
    setC(null)
    setD({})
    setOrg(null)
    if (!id) return
    if (id !== 'new')
      crm.contact(id).then((x) => {
        setC(x)
        setOrg(x.organization)
        setD({ name: x.name, phone: x.phone ?? '', email: x.email ?? '', jobTitle: x.jobTitle ?? '', organizationId: x.organization?.id ?? '' })
      })
  }, [id])

  const set = (k: string, v: string) => setD((x) => ({ ...x, [k]: v }))
  const blur = (k: string) => () => {
    if (isNew || !c) return
    const cur = { name: c.name, phone: c.phone ?? '', email: c.email ?? '', jobTitle: c.jobTitle ?? '', organizationId: c.organization?.id ?? '' }[k]
    if ((d[k] ?? '') !== cur && !(k === 'name' && !d.name?.trim())) auto.run({ [k]: d[k] ?? '' })
  }
  const err = (k: string) => (auto.error?.field === k ? auto.error.msg : undefined)

  return (
    <Drawer open={!!id} onClose={onClose} label="Contato">
      <PanelHead icon={UserRound} title={isNew && !c ? 'Novo contato' : (c?.name ?? 'Carregando…')} saving={auto.saving} onClose={onClose} />
      <div className="crm-drawer__body">
        {(isNew || c) && (
          <section className="crm-sec">
            <Input label="Nome" value={d.name ?? ''} onChange={(v) => set('name', v)} onBlur={blur('name')} autoFocus={isNew} error={err('name')} />
            <div className="crm-form__row">
              <Input
                label="Telefone / WhatsApp"
                value={formatPhone(d.phone ?? '')}
                onChange={(v) => set('phone', digits(v).slice(0, 13))}
                onBlur={blur('phone')}
                inputMode="tel"
                error={err('phone')}
                trailing={!isNew && <ReachButtons phone={c?.phone} compact />}
              />
              <Input label="E-mail" value={d.email ?? ''} onChange={(v) => set('email', v)} onBlur={blur('email')} inputMode="email" error={err('email')} />
            </div>
            <div className="crm-form__row">
              <Input label="Cargo" value={d.jobTitle ?? ''} onChange={(v) => set('jobTitle', v)} onBlur={blur('jobTitle')} />
              <EntityPicker
                kind="organizations"
                label="Empresa"
                emptyLabel="Sem empresa (pessoa física)"
                value={org}
                onChange={(r) => {
                  setOrg(r)
                  set('organizationId', r?.id ?? '')
                  if (!isNew && c) auto.run({ organizationId: r?.id ?? '' })
                }}
              />
            </div>
            {auto.error && !auto.error.field?.match(/name|phone|email/) && <p className="crm-alert">{auto.error.msg}</p>}
            {isNew && (
              <button
                className="glass-btn glass-btn--primary crm-save"
                disabled={!d.name?.trim() || auto.saving === 'saving'}
                onClick={() => {
                  const p: Record<string, string> = {}
                  for (const [k, v] of Object.entries(d)) if (v.trim()) p[k] = v.trim()
                  auto.run(p).then((ok) => ok && onClose())
                }}
              >
                {auto.saving === 'saving' ? <Loader2 size={15} className="crm-spin" /> : <Check size={15} />} Salvar contato
              </button>
            )}
          </section>
        )}
        {!isNew && c && (
          <>
            <CustomFields boot={boot} entity="contact" values={c.custom} onSave={(v) => auto.run({ custom: v })} />
            <div className="crm-panel-cta">
              <button className="glass-btn glass-btn--primary" onClick={() => onNewDeal(c)}>
                <Briefcase size={14} /> Nova negociação com {c.name.split(' ')[0]}
              </button>
            </div>
            <TaskList boot={boot} context={{ contact: { id: c.id, name: c.name, email: c.email }, organization: c.organization ?? undefined }} filter={{ contactId: c.id }} onChange={() => setRev((x) => x + 1)} />
            <Chat contactId={c.id} phone={c.phone} ai={boot.ai} onApplied={() => setRev((x) => x + 1)} />
            <RelatedDeals filter={{ contactId: c.id }} onOpenDeal={onOpenDeal} />
            <History entity="contacts" id={c.id} refreshKey={rev} me={boot.me} manager={boot.seesAll} />
          </>
        )}
      </div>
      {!isNew && c && (
        <footer className="crm-drawer__foot">
          <small className="crm-muted">Cadastrado em {new Date(c.createdAt).toLocaleDateString('pt-BR')}</small>
          <button className="glass-btn crm-btn-danger" onClick={() => del(c.id, c.name)}>
            <Trash2 size={14} /> Excluir
          </button>
        </footer>
      )}
    </Drawer>
  )
}

const ORG_FIELDS = ['name', 'cnpj', 'legalName', 'phone', 'email', 'website', 'segment', 'address', 'city', 'state'] as const

function OrgContacts({ orgId }: { orgId: string }) {
  const [list, setList] = useState<Contact[] | null>(null)
  useEffect(() => {
    crm
      .contacts('', { organizationId: orgId, limit: 200 })
      .then(setList)
      .catch(() => setList([]))
  }, [orgId])
  if (!list || list.length === 0) return null
  return (
    <section className="crm-sec">
      <h4 className="crm-sec__title">
        <Users size={14} /> Pessoas desta empresa
      </h4>
      {list.map((c) => (
        <div key={c.id} className="crm-client">
          <UserRound size={15} />
          <div>
            <b>{c.name}</b>
            <small>{[c.jobTitle, c.phone && formatPhone(c.phone), c.email].filter(Boolean).join(' · ')}</small>
          </div>
          <ReachButtons phone={c.phone} compact />
        </div>
      ))}
    </section>
  )
}

function OrganizationPanel({
  boot,
  id,
  onClose,
  onSaved,
  onOpenDeal,
}: {
  boot: Bootstrap
  id: string | 'new' | null
  onClose: () => void
  onSaved: () => void
  onOpenDeal: (d: Deal) => void
  onOpenContact: (id: string) => void
}) {
  const isNew = id === 'new'
  const [o, setO] = useState<Organization | null>(null)
  const [d, setD] = useState<Record<string, string>>({})
  const [rev, setRev] = useState(0)
  const [lookup, setLookup] = useState<{ busy: boolean; msg?: string; ok?: boolean }>({ busy: false })
  const [autoFilled, setAutoFilled] = useState<Set<string>>(new Set())
  const del = useDeleteWithUndo('organizations', () => {
    onSaved()
    onClose()
  })
  const fill = (x: Organization) => {
    setO(x)
    setD(Object.fromEntries(ORG_FIELDS.map((k) => [k, (x[k] as string | undefined) ?? ''])))
  }
  const auto = useAutosave(
    (p) => (isNew && !o ? crm.createOrganization(p as OrganizationFields) : crm.updateOrganization(o!.id, p as OrganizationFields)),
    (r) => {
      fill(r)
      setRev((x) => x + 1)
      onSaved()
    },
  )

  useEffect(() => {
    setO(null)
    setD({})
    setLookup({ busy: false })
    setAutoFilled(new Set())
    if (id && id !== 'new') crm.organization(id).then(fill)
  }, [id])

  const set = (k: string, v: string) => {
    setD((x) => ({ ...x, [k]: v }))
    if (autoFilled.has(k)) setAutoFilled((s) => new Set([...s].filter((x) => x !== k)))
  }
  const blur = (k: string) => () => {
    if (!o) return
    if ((d[k] ?? '') !== ((o[k as keyof Organization] as string | undefined) ?? '') && !(k === 'name' && !d.name?.trim())) auto.run({ [k]: d[k] ?? '' })
  }
  const err = (k: string) => (auto.error?.field === k ? auto.error.msg : undefined)
  const by = (k: string) => o?.filledBy?.[k] ?? (autoFilled.has(k) ? 'receita' : undefined)

  // New organization: a complete CNPJ fills the form right away.
  const cnpj = digits(d.cnpj ?? '')
  useEffect(() => {
    if (!isNew || o || cnpj.length !== 14) return
    setLookup({ busy: true })
    crm
      .cnpj(cnpj)
      .then((info) => {
        const got: Record<string, string> = { name: info.name, legalName: info.legalName, phone: info.phone ?? '', email: info.email ?? '', segment: info.segment ?? '', address: info.address ?? '', city: info.city ?? '', state: info.state ?? '' }
        const done = new Set<string>()
        setD((x) => {
          const n = { ...x }
          for (const [k, v] of Object.entries(got))
            if (v && !n[k]) {
              n[k] = v
              done.add(k)
            }
          return n
        })
        setAutoFilled(done)
        setLookup({ busy: false, ok: true, msg: info.active ? 'Encontramos! Preenchemos o que faltava.' : 'Encontramos, mas este CNPJ não está ativo na Receita.' })
      })
      .catch((e) => setLookup({ busy: false, msg: errMessage(e) }))
  }, [cnpj, isNew, o])

  const enrich = async () => {
    if (!o) return
    setLookup({ busy: true })
    try {
      const r = await crm.enrich(o.id)
      fill(r.organization)
      setRev((x) => x + 1)
      onSaved()
      const n = Object.values(r.filled).flat().length
      setLookup({ busy: false, ok: true, msg: n ? `Pronto! ${n} ${n === 1 ? 'campo preenchido' : 'campos preenchidos'} sozinhos.` : 'Nada novo: os campos já estavam preenchidos.' })
    } catch (e) {
      setLookup({ busy: false, msg: errMessage(e) })
    }
  }

  return (
    <Drawer open={!!id} onClose={onClose} label="Empresa">
      <PanelHead icon={Building2} title={isNew && !o ? 'Nova empresa' : (o?.name ?? 'Carregando…')} saving={auto.saving} onClose={onClose} />
      <div className="crm-drawer__body">
        {(isNew || o) && (
          <section className="crm-sec">
            <div className="crm-cnpj">
              <Input
                label="CNPJ"
                value={formatCnpj(d.cnpj ?? '')}
                onChange={(v) => set('cnpj', digits(v).slice(0, 14))}
                onBlur={blur('cnpj')}
                inputMode="numeric"
                placeholder="00.000.000/0000-00"
                autoFocus={isNew}
                error={err('cnpj')}
                hint={
                  lookup.busy ? (
                    <span className="crm-lookup">
                      <Loader2 size={12} className="crm-spin" /> Buscando na Receita Federal…
                    </span>
                  ) : lookup.msg ? (
                    <span className={`crm-lookup ${lookup.ok ? 'is-ok' : 'is-err'}`}>
                      {lookup.ok && <Sparkles size={12} />} {lookup.msg}
                    </span>
                  ) : isNew ? (
                    'Digite o CNPJ e o resto se preenche sozinho.'
                  ) : undefined
                }
              />
              {o && o.cnpj && (
                <button className="glass-btn crm-cnpj__btn" onClick={enrich} disabled={lookup.busy} title="Completar os campos vazios com os dados da Receita">
                  <Sparkles size={14} /> Buscar dados
                </button>
              )}
            </div>
            <Input label="Nome da empresa" value={d.name ?? ''} onChange={(v) => set('name', v)} onBlur={blur('name')} error={err('name')} filledBy={by('name')} />
            <Input label="Razão social" value={d.legalName ?? ''} onChange={(v) => set('legalName', v)} onBlur={blur('legalName')} filledBy={by('legalName')} />
            <div className="crm-form__row">
              <Input
                label="Telefone"
                value={formatPhone(d.phone ?? '')}
                onChange={(v) => set('phone', digits(v).slice(0, 13))}
                onBlur={blur('phone')}
                inputMode="tel"
                error={err('phone')}
                filledBy={by('phone')}
              />
              <Input label="E-mail" value={d.email ?? ''} onChange={(v) => set('email', v)} onBlur={blur('email')} inputMode="email" error={err('email')} filledBy={by('email')} />
            </div>
            <div className="crm-form__row">
              <Input label="Site" value={d.website ?? ''} onChange={(v) => set('website', v)} onBlur={blur('website')} inputMode="url" error={err('website')} />
              <Input label="Segmento" value={d.segment ?? ''} onChange={(v) => set('segment', v)} onBlur={blur('segment')} filledBy={by('segment')} />
            </div>
            <Input label="Endereço" value={d.address ?? ''} onChange={(v) => set('address', v)} onBlur={blur('address')} filledBy={by('address')} />
            <div className="crm-form__row crm-form__row--city">
              <Input label="Cidade" value={d.city ?? ''} onChange={(v) => set('city', v)} onBlur={blur('city')} filledBy={by('city')} />
              <Input label="UF" value={d.state ?? ''} onChange={(v) => set('state', v.toUpperCase().slice(0, 2))} onBlur={blur('state')} maxLength={2} error={err('state')} filledBy={by('state')} />
            </div>
            {auto.error && !auto.error.field && <p className="crm-alert">{auto.error.msg}</p>}
            {isNew && !o && (
              <button
                className="glass-btn glass-btn--primary crm-save"
                disabled={!d.name?.trim() || auto.saving === 'saving'}
                onClick={() => {
                  const p: Record<string, string> = {}
                  // Untouched Receita fields are re-filled (and tagged) by the server.
                  for (const [k, v] of Object.entries(d)) if (v.trim() && (k === 'name' || !autoFilled.has(k))) p[k] = v.trim()
                  auto.run(p).then((ok) => ok && onClose())
                }}
              >
                {auto.saving === 'saving' ? <Loader2 size={15} className="crm-spin" /> : <Check size={15} />} Salvar empresa
              </button>
            )}
          </section>
        )}
        {o && !isNew && (
          <>
            <CustomFields boot={boot} entity="organization" values={o.custom} onSave={(v) => auto.run({ custom: v })} />
            <OrgContacts orgId={o.id} />
            <TaskList boot={boot} context={{ organization: { id: o.id, name: o.name } }} filter={{ organizationId: o.id }} onChange={() => setRev((x) => x + 1)} />
            <RelatedDeals filter={{ organizationId: o.id }} onOpenDeal={onOpenDeal} />
            <History entity="organizations" id={o.id} refreshKey={rev} me={boot.me} manager={boot.seesAll} />
          </>
        )}
      </div>
      {o && !isNew && (
        <footer className="crm-drawer__foot">
          <small className="crm-muted">
            {o.contacts} {o.contacts === 1 ? 'contato' : 'contatos'} · cadastrada em {new Date(o.createdAt).toLocaleDateString('pt-BR')}
          </small>
          <button className="glass-btn crm-btn-danger" onClick={() => del(o.id, o.name)}>
            <Trash2 size={14} /> Excluir
          </button>
        </footer>
      )}
    </Drawer>
  )
}
