import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Building2, Check, ClipboardList, Loader2, Search, Sparkles, User, UserRound, Zap } from 'lucide-react'
import { ApiError } from '@/core/api'
import {
  crm,
  digits,
  formatCnpj,
  formatPhone,
  type Bootstrap,
  type CnpjInfo,
  type Contact,
  type Deal,
  type NewDeal,
  type Organization,
} from './api'
import { AutoBadge, ChipPicker, DateField, errMessage, Input, Modal, MoneyInput, Select, Stars, useDebounced } from './ui'

type Step = 'quick' | 'ask' | 'company' | 'contact' | 'details'
const STEPS: { id: Step; label: string }[] = [
  { id: 'quick', label: 'Básico' },
  { id: 'company', label: 'Empresa' },
  { id: 'contact', label: 'Contato' },
  { id: 'details', label: 'Detalhes' },
]

interface Form {
  clientName: string
  contact: Contact | null // chosen existing contact
  phone: string
  valueCents: number
  title: string
  isCompany: boolean
  org: Organization | null // chosen existing organization
  orgName: string
  cnpj: string
  legalName: string
  orgPhone: string
  orgEmail: string
  website: string
  segment: string
  address: string
  city: string
  state: string
  email: string
  jobTitle: string
  stageId: string
  sourceId: string
  expectedCloseOn: string
  rating: number
  ownerId: string
}

const empty = (stageId = ''): Form => ({
  clientName: '', contact: null, phone: '', valueCents: 0, title: '',
  isCompany: false, org: null, orgName: '', cnpj: '', legalName: '', orgPhone: '', orgEmail: '', website: '', segment: '', address: '', city: '', state: '',
  email: '', jobTitle: '', stageId, sourceId: '', expectedCloseOn: '', rating: 0, ownerId: '',
})

/**
 * Nova negociação: three fields and done. Then we ask whether to fill in the
 * rest (empresa, contato, detalhes); "não" creates it right away.
 */
export function QuickCreate({
  open,
  onClose,
  boot,
  pipelineId,
  stageId,
  onCreated,
  contact,
}: {
  open: boolean
  onClose: () => void
  boot: Bootstrap
  pipelineId: string
  stageId?: string
  onCreated: (d: Deal) => void
  /** Start with this client already chosen ("Nova negociação" from a contact). */
  contact?: Contact | null
}) {
  const pipeline = boot.pipelines.find((p) => p.id === pipelineId) ?? boot.pipelines[0]
  const [step, setStep] = useState<Step>('quick')
  const [f, setF] = useState<Form>(() => empty(stageId))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [filled, setFilled] = useState<Set<string>>(new Set())

  // Closing keeps a draft: reopening continues where the person stopped.
  const dirty = f.clientName.trim() !== '' || f.contact !== null || f.valueCents > 0 || f.title.trim() !== '' || f.orgName.trim() !== '' || f.cnpj !== ''
  const [restored, setRestored] = useState(false)
  const reset = () => {
    setStep('quick')
    setF(empty(stageId ?? pipeline?.stages[0]?.id ?? ''))
    setErrors({})
    setFilled(new Set())
    setRestored(false)
  }
  useEffect(() => {
    if (!open) return
    if (contact) {
      reset()
      setF((x) => ({ ...x, contact }))
      return
    }
    if (dirty) {
      setRestored(true)
      if (stageId) setF((x) => ({ ...x, stageId }))
    } else reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((x) => ({ ...x, [k]: v }))
    setErrors((e) => ({ ...e, [k]: '' }))
    if (filled.has(k)) setFilled((s) => new Set([...s].filter((x) => x !== k)))
  }

  const quickValid = f.clientName.trim() !== '' || f.contact !== null

  const submit = async () => {
    if (!quickValid && !f.orgName.trim() && !f.org) {
      setStep('quick')
      setErrors({ clientName: 'Diga quem é o cliente.' })
      return
    }
    const n: NewDeal = { title: f.title.trim() || undefined, valueCents: f.valueCents, pipelineId: pipeline.id, rating: f.rating }
    if (f.stageId) n.stageId = f.stageId
    if (f.sourceId) n.sourceId = f.sourceId
    if (f.ownerId) n.ownerId = f.ownerId
    if (f.expectedCloseOn) n.expectedCloseOn = f.expectedCloseOn
    if (f.contact) n.contactId = f.contact.id
    else if (f.clientName.trim()) {
      n.contact = { name: f.clientName.trim() }
      if (f.phone) n.contact.phone = f.phone
      if (f.email) n.contact.email = f.email
      if (f.jobTitle) n.contact.jobTitle = f.jobTitle
    }
    if (f.isCompany) {
      if (f.org) n.organizationId = f.org.id
      else if (f.orgName.trim()) {
        const o: NonNullable<NewDeal['organization']> = { name: f.orgName.trim() }
        // Fields the Receita filled (and nobody edited) are left to the server's
        // auto-fill, which records where each one came from.
        const opt: [string, keyof Form][] = [
          ['cnpj', 'cnpj'], ['legalName', 'legalName'], ['phone', 'orgPhone'], ['email', 'orgEmail'], ['website', 'website'],
          ['segment', 'segment'], ['address', 'address'], ['city', 'city'], ['state', 'state'],
        ]
        for (const [k, fk] of opt) {
          const v = String(f[fk]).trim()
          if (v && !filled.has(fk)) (o as Record<string, string>)[k] = v
        }
        n.organization = o
      }
    }
    setSaving(true)
    try {
      const d = await crm.createDeal(n)
      onCreated(d)
      setF(empty())
      setRestored(false)
      onClose()
    } catch (err) {
      const field = err instanceof ApiError ? err.field : undefined
      const msg = errMessage(err)
      const map: Record<string, [Step, keyof Form]> = {
        'contact.name': ['quick', 'clientName'], 'contact.phone': ['quick', 'phone'], title: ['quick', 'title'],
        'contact.email': ['contact', 'email'], 'organization.cnpj': ['company', 'cnpj'], cnpj: ['company', 'cnpj'],
        'organization.name': ['company', 'orgName'], 'organization.phone': ['company', 'orgPhone'],
        'organization.email': ['company', 'orgEmail'], 'organization.state': ['company', 'state'],
      }
      const hit = field ? map[field] : undefined
      if (hit) {
        setStep(hit[0])
        setErrors({ [hit[1]]: msg })
      } else setErrors({ _: msg })
    } finally {
      setSaving(false)
    }
  }

  const order: Step[] = ['quick', 'ask', 'company', ...(f.contact ? [] : (['contact'] as Step[])), 'details']
  const next = () => setStep(order[Math.min(order.indexOf(step) + 1, order.length - 1)])
  const back = () => setStep(step === 'company' ? 'ask' : order[Math.max(order.indexOf(step) - 1, 0)])
  const last = step === 'details'

  const title =
    step === 'quick' ? 'Nova negociação' : step === 'ask' ? 'Quer completar o cadastro?' : step === 'company' ? 'Empresa' : step === 'contact' ? 'Contato' : 'Detalhes da negociação'
  const subtitle =
    step === 'quick'
      ? 'Só o essencial. Leva uns 10 segundos.'
      : step === 'ask'
        ? 'É opcional — dá para completar depois, a qualquer momento.'
        : step === 'company'
          ? 'Digite o CNPJ e o resto se preenche sozinho.'
          : step === 'contact'
            ? `Mais sobre ${f.clientName || 'o cliente'}.`
            : 'Onde ela está e de onde veio.'

  const footer =
    step === 'quick' ? (
      <>
        <span className="crm-modal__foot-hint">Enter para continuar</span>
        <button className="glass-btn glass-btn--primary" disabled={!quickValid} onClick={() => (quickValid ? setStep('ask') : setErrors({ clientName: 'Diga quem é o cliente.' }))}>
          Continuar <ArrowRight size={15} />
        </button>
      </>
    ) : step === 'ask' ? null : (
      <>
        <button className="glass-btn" onClick={back}>
          <ArrowLeft size={15} /> Voltar
        </button>
        <span className="crm-grow" />
        {!last && (
          <button className="glass-btn" onClick={next}>
            Pular esta etapa
          </button>
        )}
        <button className="glass-btn glass-btn--primary" disabled={saving} onClick={last ? submit : next}>
          {saving ? <Loader2 size={15} className="crm-spin" /> : last ? <Check size={15} /> : <ArrowRight size={15} />}
          {last ? 'Criar negociação' : 'Próximo'}
        </button>
      </>
    )

  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} footer={footer} backdropCloses={false}>
      {restored && (
        <p className="crm-draft">
          Continuamos de onde você parou.
          <button className="crm-link" onClick={reset}>
            Começar do zero
          </button>
        </p>
      )}
      {step !== 'quick' && step !== 'ask' && (
        <ol className="crm-steps" aria-label="Etapas do cadastro">
          {STEPS.filter((s) => !(s.id === 'contact' && f.contact)).map((s) => {
            const i = order.indexOf(s.id)
            const cur = order.indexOf(step)
            return (
              <li key={s.id} className={i === cur ? 'is-current' : i < cur ? 'is-done' : ''}>
                <span>{i < cur ? <Check size={11} strokeWidth={3} /> : STEPS.findIndex((x) => x.id === s.id) + 1}</span>
                {s.label}
              </li>
            )
          })}
        </ol>
      )}
      {errors._ && <p className="crm-alert">{errors._}</p>}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -18 }}
          transition={{ duration: 0.18 }}
          className="crm-form"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && step === 'quick' && quickValid && !(e.target as HTMLElement).closest('.crm-suggest')) {
              e.preventDefault()
              setStep('ask')
            }
          }}
        >
          {step === 'quick' && <QuickStep f={f} set={set} setF={setF} errors={errors} />}
          {step === 'ask' && (
            <div className="crm-ask">
              <div className="crm-ask__summary">
                <UserRound size={18} />
                <div>
                  <b>{f.title.trim() || f.contact?.name || f.clientName}</b>
                  <small>
                    {f.contact?.name ?? f.clientName}
                    {f.phone && ` · ${formatPhone(f.phone)}`}
                    {f.valueCents > 0 && ` · ${(f.valueCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`}
                  </small>
                </div>
              </div>
              <ul className="crm-ask__list">
                <li>
                  <Building2 size={16} /> <b>Empresa</b> — com o CNPJ, os dados se preenchem sozinhos
                </li>
                {!f.contact && (
                  <li>
                    <User size={16} /> <b>Contato</b> — e-mail e cargo
                  </li>
                )}
                <li>
                  <ClipboardList size={16} /> <b>Detalhes</b> — etapa, origem, previsão e qualificação
                </li>
              </ul>
              <div className="crm-ask__actions">
                <button className="glass-btn crm-ask__btn" onClick={() => setStep('company')}>
                  Sim, completar agora
                </button>
                <button className="glass-btn glass-btn--primary crm-ask__btn" disabled={saving} onClick={submit}>
                  {saving ? <Loader2 size={15} className="crm-spin" /> : <Zap size={15} />} Não, só criar
                </button>
              </div>
              <button className="crm-link" onClick={() => setStep('quick')}>
                <ArrowLeft size={13} /> Voltar e corrigir
              </button>
            </div>
          )}
          {step === 'company' && <CompanyStep f={f} set={set} setF={setF} errors={errors} filled={filled} setFilled={setFilled} />}
          {step === 'contact' && (
            <>
              <Input label="E-mail" value={f.email} onChange={(v) => set('email', v)} inputMode="email" placeholder="nome@exemplo.com" error={errors.email} autoFocus />
              <Input label="Cargo" value={f.jobTitle} onChange={(v) => set('jobTitle', v)} placeholder="Ex.: Dono, Compras, Gerente" />
            </>
          )}
          {step === 'details' && (
            <>
              <ChipPicker
                label="Em que etapa está?"
                value={f.stageId}
                allowNone={false}
                onChange={(v) => set('stageId', v)}
                options={pipeline.stages.map((s) => ({ value: s.id, label: s.name }))}
              />
              <ChipPicker label="De onde veio o cliente? (fonte)" value={f.sourceId} onChange={(v) => set('sourceId', v)} options={boot.sources.map((s) => ({ value: s.id, label: s.name }))} />
              <div className="crm-form__row">
                <DateField label="Previsão de fechamento" value={f.expectedCloseOn} onChange={(v) => set('expectedCloseOn', v)} />
                {boot.seesAll && boot.users.length > 1 && (
                  <Select label="Responsável" value={f.ownerId} onChange={(v) => set('ownerId', v)} empty="Eu mesmo" options={boot.users.map((u) => ({ value: u.id, label: u.name }))} />
                )}
              </div>
              <div className="crm-field">
                <span className="crm-field__label">Qualificação — quão quente está?</span>
                <Stars value={f.rating} onChange={(v) => set('rating', v)} size={24} />
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </Modal>
  )
}

type StepProps = {
  f: Form
  set: <K extends keyof Form>(k: K, v: Form[K]) => void
  setF: React.Dispatch<React.SetStateAction<Form>>
  errors: Record<string, string>
}

function QuickStep({ f, set, setF, errors }: StepProps) {
  const q = useDebounced(f.clientName, 220)
  const [matches, setMatches] = useState<Contact[]>([])
  useEffect(() => {
    if (f.contact || q.trim().length < 2) return setMatches([])
    let alive = true
    crm.contacts(q).then((r) => alive && setMatches(r.slice(0, 4))).catch(() => {})
    return () => {
      alive = false
    }
  }, [q, f.contact])

  return (
    <>
      {f.contact ? (
        <div className="crm-field">
          <span className="crm-field__label">Cliente</span>
          <div className="crm-picked">
            <UserRound size={16} />
            <div>
              <b>{f.contact.name}</b>
              <small>{[f.contact.phone && formatPhone(f.contact.phone), f.contact.organization?.name].filter(Boolean).join(' · ') || 'Já cadastrado'}</small>
            </div>
            <button className="crm-link" onClick={() => setF((x) => ({ ...x, contact: null }))}>
              Trocar
            </button>
          </div>
        </div>
      ) : (
        <div className="crm-suggest-wrap">
          <Input
            label="Quem é o cliente?"
            value={f.clientName}
            onChange={(v) => set('clientName', v)}
            placeholder="Nome da pessoa"
            error={errors.clientName}
            autoFocus
            hint="Se já estiver cadastrado, ele aparece aqui embaixo."
          />
          {matches.length > 0 && (
            <div className="crm-suggest" role="listbox" aria-label="Clientes já cadastrados">
              <small>Já cadastrados — clique para usar</small>
              {matches.map((c) => (
                <button
                  key={c.id}
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    setF((x) => ({ ...x, contact: c, clientName: c.name, phone: c.phone ?? '', isCompany: !!c.organization }))
                    setMatches([])
                  }}
                >
                  <UserRound size={14} />
                  <span>{c.name}</span>
                  <small>{[c.phone && formatPhone(c.phone), c.organization?.name].filter(Boolean).join(' · ')}</small>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {!f.contact && (
        <Input
          label="Telefone ou WhatsApp (opcional)"
          value={formatPhone(f.phone)}
          onChange={(v) => set('phone', digits(v).slice(0, 13))}
          inputMode="tel"
          placeholder="(11) 98888-7777"
          error={errors.phone}
        />
      )}
      <div className="crm-form__row">
        <MoneyInput label="Valor (opcional)" cents={f.valueCents} onChange={(v) => set('valueCents', v)} />
        <Input
          label="O que está vendendo? (opcional)"
          value={f.title}
          onChange={(v) => set('title', v)}
          placeholder="Ex.: Bolo de aniversário"
          error={errors.title}
          maxLength={160}
        />
      </div>
    </>
  )
}

function CompanyStep({ f, set, setF, errors, filled, setFilled }: StepProps & { filled: Set<string>; setFilled: (s: Set<string>) => void }) {
  const [lookup, setLookup] = useState<{ state: 'idle' | 'loading' | 'done' | 'error'; msg?: string; info?: CnpjInfo }>({ state: 'idle' })
  const lastCnpj = useRef('')
  const q = useDebounced(f.orgName, 220)
  const [matches, setMatches] = useState<Organization[]>([])

  useEffect(() => {
    if (!f.isCompany || f.org || q.trim().length < 2 || filled.has('orgName')) return setMatches([])
    let alive = true
    crm.organizations(q).then((r) => alive && setMatches(r.slice(0, 4))).catch(() => {})
    return () => {
      alive = false
    }
  }, [q, f.isCompany, f.org, filled])

  // A complete CNPJ fills the company by itself (Receita Federal via the API).
  const c = digits(f.cnpj)
  useEffect(() => {
    if (c.length !== 14 || c === lastCnpj.current) return
    lastCnpj.current = c
    setLookup({ state: 'loading' })
    crm
      .cnpj(c)
      .then((info) => {
        const auto: Partial<Form> = {}
        const fill = (k: keyof Form, v?: string) => {
          if (v && !(f[k] as string)) {
            ;(auto as Record<string, string>)[k] = v
          }
        }
        fill('orgName', info.name)
        fill('legalName', info.legalName)
        fill('orgPhone', info.phone)
        fill('orgEmail', info.email)
        fill('segment', info.segment)
        fill('address', info.address)
        fill('city', info.city)
        fill('state', info.state)
        setF((x) => ({ ...x, ...auto }))
        setFilled(new Set([...filled, ...Object.keys(auto)]))
        setLookup({ state: 'done', info, msg: info.active ? undefined : 'Atenção: este CNPJ não está ativo na Receita.' })
      })
      .catch((err) => setLookup({ state: 'error', msg: errMessage(err) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c])

  const by = (k: string) => (filled.has(k) ? 'receita' : undefined)

  return (
    <>
      <div className="crm-toggle2" role="radiogroup" aria-label="Tipo de cliente">
        <button role="radio" aria-checked={!f.isCompany} className={!f.isCompany ? 'is-on' : ''} onClick={() => set('isCompany', false)}>
          {!f.isCompany && <motion.span layoutId="crm-toggle2-bubble" className="crm-toggle2__bubble" transition={{ type: 'spring', stiffness: 420, damping: 30 }} />}
          <UserRound size={16} /> Pessoa física
        </button>
        <button role="radio" aria-checked={f.isCompany} className={f.isCompany ? 'is-on' : ''} onClick={() => set('isCompany', true)}>
          {f.isCompany && <motion.span layoutId="crm-toggle2-bubble" className="crm-toggle2__bubble" transition={{ type: 'spring', stiffness: 420, damping: 30 }} />}
          <Building2 size={16} /> Empresa
        </button>
      </div>
      {!f.isCompany ? (
        <p className="crm-note">Tudo certo — vendas para pessoa física não precisam de empresa. Clique em “Próximo”.</p>
      ) : f.org ? (
        <div className="crm-picked">
          <Building2 size={16} />
          <div>
            <b>{f.org.name}</b>
            <small>{f.org.cnpj ? formatCnpj(f.org.cnpj) : 'Já cadastrada'}</small>
          </div>
          <button className="crm-link" onClick={() => set('org', null)}>
            Trocar
          </button>
        </div>
      ) : (
        <>
          <Input
            label="CNPJ"
            value={formatCnpj(f.cnpj)}
            onChange={(v) => set('cnpj', digits(v).slice(0, 14))}
            inputMode="numeric"
            placeholder="00.000.000/0000-00"
            error={errors.cnpj}
            autoFocus
            hint={
              lookup.state === 'loading' ? (
                <span className="crm-lookup">
                  <Loader2 size={12} className="crm-spin" /> Buscando na Receita Federal…
                </span>
              ) : lookup.state === 'done' ? (
                <span className="crm-lookup is-ok">
                  <Sparkles size={12} /> Encontramos! Preenchemos o que faltava. {lookup.msg}
                </span>
              ) : lookup.state === 'error' ? (
                <span className="crm-lookup is-err">{lookup.msg}</span>
              ) : (
                'Não sabe? Pode deixar em branco e digitar só o nome.'
              )
            }
            trailing={<Search size={15} className="crm-field__icon" />}
          />
          <div className="crm-suggest-wrap">
            <Input label="Nome da empresa" value={f.orgName} onChange={(v) => set('orgName', v)} placeholder="Ex.: Padaria Pão Quente" error={errors.orgName} filledBy={by('orgName')} />
            {matches.length > 0 && (
              <div className="crm-suggest" role="listbox" aria-label="Empresas já cadastradas">
                <small>Já cadastradas — clique para usar</small>
                {matches.map((o) => (
                  <button key={o.id} role="option" aria-selected={false} onClick={() => setF((x) => ({ ...x, org: o }))}>
                    <Building2 size={14} />
                    <span>{o.name}</span>
                    <small>{o.cnpj ? formatCnpj(o.cnpj) : o.city}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="crm-form__row">
            <Input label="Telefone da empresa" value={formatPhone(f.orgPhone)} onChange={(v) => set('orgPhone', digits(v).slice(0, 13))} inputMode="tel" error={errors.orgPhone} filledBy={by('orgPhone')} />
            <Input label="Site" value={f.website} onChange={(v) => set('website', v)} placeholder="www.exemplo.com.br" inputMode="url" />
          </div>
          <div className="crm-form__row crm-form__row--city">
            <Input label="Cidade" value={f.city} onChange={(v) => set('city', v)} filledBy={by('city')} />
            <Input label="UF" value={f.state} onChange={(v) => set('state', v.toUpperCase().slice(0, 2))} maxLength={2} error={errors.state} filledBy={by('state')} />
          </div>
          {(f.legalName || f.segment || f.address) && (
            <div className="crm-filled">
              {f.legalName && (
                <p>
                  <span>Razão social {by('legalName') && <AutoBadge source="receita" />}</span>
                  {f.legalName}
                </p>
              )}
              {f.segment && (
                <p>
                  <span>Segmento {by('segment') && <AutoBadge source="receita" />}</span>
                  {f.segment}
                </p>
              )}
              {f.address && (
                <p>
                  <span>Endereço {by('address') && <AutoBadge source="receita" />}</span>
                  {f.address}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}
