import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  FileSpreadsheet,
  Link2,
  Loader2,
  Mail,
  Megaphone,
  MessageCircle,
  NotebookPen,
  Pause,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react'
import { ago } from '@/core/format'
import { useShell } from '@/core/shell'
import { Toggle } from '@/shell/login/controls'
import { GlassSelect } from '@/ui/GlassSelect'
import { integrations, TARGET_LABEL, type Bootstrap, type FieldTarget, type Hub, type Integration, type IntegrationLog } from './api'
import {
  CONNECTORS,
  ConnectorSettings,
  ConnectorWizard,
  isConnector,
  LinkBox,
  LocalLinkWarning,
  TEST_HEADERS,
  TEST_NOTE,
  type ConnectorKind,
} from './Connectors'
import { ImportWizard } from './ImportWizard'
import { QRConnect, TestMessage, WhatsAppSettings, WhatsAppWizard } from './WhatsApp'
import { ChipPicker, Drawer, errMessage, Input, Modal } from './ui'

/* ── Catálogo ──────────────────────────────────────────────────────────── */

const PRESETS = [
  { id: 'site', label: 'Formulário do meu site' },
  { id: 'zapier', label: 'Zapier' },
  { id: 'make', label: 'Make' },
  { id: 'n8n', label: 'n8n' },
  { id: 'api', label: 'Meu sistema (API)' },
  { id: 'other', label: 'Outro' },
]

const KIND: Record<string, { label: string; icon: LucideIcon }> = {
  webhook_in: { label: 'Recebe dados por link', icon: Link2 },
  webhook_out: { label: 'Avisa outro sistema', icon: Bell },
  import: { label: 'Importação de planilhas', icon: FileSpreadsheet },
  whatsapp: { label: 'WhatsApp', icon: MessageCircle },
  meta_leads: { label: 'Leads do Facebook e Instagram', icon: Megaphone },
  calendar: { label: 'Agenda (Google, Outlook, iPhone)', icon: CalendarDays },
  gsheet: { label: 'Planilha sincronizada', icon: FileSpreadsheet },
  notes_in: { label: 'Anotações de outros apps', icon: NotebookPen },
  email_in: { label: 'E-mails no histórico', icon: Mail },
  site: { label: 'Métricas do site', icon: BarChart3 },
}
const TOKEN_KINDS = ['webhook_in', 'meta_leads', 'calendar', 'notes_in', 'email_in', 'site']

const WA_PROVIDER: Record<string, string> = { waha: 'QR code', meta: 'API oficial da Meta', custom: 'API própria' }
const kindLabel = (i: Integration) => (i.kind === 'whatsapp' ? `WhatsApp · ${WA_PROVIDER[i.config.provider ?? ''] ?? ''}` : (KIND[i.kind] ?? KIND.webhook_in).label)

// Links that only receive: until something real arrives (tests don't count),
// the connection isn't working yet, whatever the setup screen said.
const WAITS_FOR_DATA = ['webhook_in', 'meta_leads', 'notes_in', 'email_in', 'site']
function connStatus(i: Integration): { cls: string; label: string } {
  if (i.status === 'paused') return { cls: 'is-paused', label: 'Pausada' }
  if (i.kind === 'webhook_out' && i.failures > 0) return { cls: 'is-error', label: 'Com erro' }
  if (WAITS_FOR_DATA.includes(i.kind) && i.received === 0)
    return { cls: 'is-wait', label: i.kind === 'meta_leads' ? 'Aguardando 1º lead' : 'Aguardando dados' }
  return { cls: 'is-on', label: 'Ativa' }
}

function useCopy() {
  const [copied, setCopied] = useState('')
  return {
    copied,
    copy: (text: string, key = 'x') => {
      navigator.clipboard?.writeText(text).then(() => {
        setCopied(key)
        window.setTimeout(() => setCopied(''), 1600)
      })
    },
  }
}

/** Central de integrações. */
export function IntegrationsView({ boot, onDataChanged }: { boot: Bootstrap; onDataChanged: () => void }) {
  const { toast } = useShell()
  const [hub, setHub] = useState<Hub | null>(null)
  const [error, setError] = useState('')
  const [wizard, setWizard] = useState<'in' | 'out' | 'import' | 'wa' | null>(null)
  const [conn, setConn] = useState<ConnectorKind | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const load = useCallback(() => {
    integrations
      .hub()
      .then(setHub)
      .catch((err) => setError(errMessage(err)))
  }, [])
  useEffect(load, [load])
  // Keep counters fresh while the screen is open (new leads arriving).
  useEffect(() => {
    const t = window.setInterval(load, 15_000)
    return () => window.clearInterval(t)
  }, [load])

  if (error && !hub) return <p className="crm-alert">{error}</p>
  if (!hub) return <p className="crm-muted">Carregando…</p>

  const open = hub.integrations.find((i) => i.id === openId) ?? null

  return (
    <div className="crm-int">
      <section className="crm-int__intro glass">
        <Sparkles size={20} />
        <div>
          <h3>Conecte o CRM ao que você já usa</h3>
          <p>Os dados chegam sozinhos, se encaixam nos campos certos e nunca apagam o que você digitou. Clientes repetidos são reconhecidos — nada fica duplicado.</p>
        </div>
      </section>

      {(hub.integrations.length > 0 || boot.google.connected) && (
        <section className="crm-int__sec" data-tour="int-connected">
          <h4 className="crm-sec__title">Suas conexões</h4>
          <div className="crm-int__grid">
            {boot.google.connected && (
              <button className="crm-int__card is-mine" onClick={() => setConn('calendar')}>
                <span className="crm-int__icon">
                  <CalendarDays size={18} />
                </span>
                <div className="crm-int__text">
                  <b>Google Agenda</b>
                  <small>{boot.google.email}</small>
                  <small className="crm-int__stats">Tarefas viram eventos na sua agenda</small>
                </div>
                <span className="crm-int__status is-on">Ativa</span>
              </button>
            )}
            {hub.integrations.map((i) => {
              const k = KIND[i.kind] ?? KIND.webhook_in
              const st = connStatus(i)
              return (
                <button key={i.id} className="crm-int__card is-mine" onClick={() => setOpenId(i.id)}>
                  <span className="crm-int__icon">
                    <k.icon size={18} />
                  </span>
                  <div className="crm-int__text">
                    <b>{i.name}</b>
                    <small>{kindLabel(i)}</small>
                    <small className="crm-int__stats">
                      {i.kind === 'webhook_out'
                        ? `${i.sent} ${i.sent === 1 ? 'aviso enviado' : 'avisos enviados'}`
                        : i.kind === 'calendar'
                          ? `${i.sent} ${i.sent === 1 ? 'atualização' : 'atualizações'} da agenda`
                          : i.kind === 'site'
                            ? `${i.received} ${i.received === 1 ? 'visita' : 'visitas'}`
                            : `${i.received} ${i.received === 1 ? 'recebido' : 'recebidos'}`}
                      {i.lastEventAt && ` · último ${ago(i.lastEventAt)}`}
                    </small>
                  </div>
                  <span className={`crm-int__status ${st.cls}`}>{st.label}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      <section className="crm-int__sec">
        <h4 className="crm-sec__title">Preenchimento automático</h4>
        <div className="crm-int__card is-static">
          <span className="crm-int__icon is-auto">
            <Sparkles size={18} />
          </span>
          <div className="crm-int__text">
            <b>Receita Federal (CNPJ)</b>
            <small>Ao digitar o CNPJ, nome, endereço, telefone e segmento da empresa se preenchem sozinhos.</small>
          </div>
          <Toggle
            checked={hub.receita}
            label={hub.receita ? 'Ligado' : 'Desligado'}
            onChange={async (on) => {
              setHub({ ...hub, receita: on })
              try {
                await integrations.setReceita(on)
                toast(on ? 'Preenchimento pela Receita ligado' : 'Preenchimento pela Receita desligado')
              } catch (err) {
                toast(errMessage(err))
                load()
              }
            }}
          />
        </div>
      </section>

      <section className="crm-int__sec" data-tour="int-catalog">
        <h4 className="crm-sec__title">Conectar algo novo</h4>
        <div className="crm-int__grid">
          <CatalogCard
            icon={MessageCircle}
            title="WhatsApp"
            text="Converse com os clientes de dentro do CRM. Quem mandar mensagem entra sozinho como contato. Pela API oficial da Meta (recomendado), por QR code ou pela sua própria API."
            action="Conectar"
            onClick={() => setWizard('wa')}
          />
          <CatalogCard
            icon={FileSpreadsheet}
            title="Planilha ou outro CRM"
            text="Traga seus clientes do Excel, Google Planilhas, RD Station, HubSpot, Pipedrive, Agendor…"
            action="Importar"
            onClick={() => setWizard('import')}
          />
          <CatalogCard
            icon={Link2}
            title="Formulário, site ou qualquer sistema"
            text="Ganhe um link: tudo que for enviado para ele vira contato e negociação. Funciona com Zapier, Make, n8n e APIs."
            action="Receber dados"
            onClick={() => setWizard('in')}
          />
          <CatalogCard
            icon={Bell}
            title="Avisar outro sistema"
            text="Quando entrar um cliente, mudar de etapa ou fechar uma venda, avisamos o sistema que você quiser."
            action="Configurar"
            onClick={() => setWizard('out')}
          />
          {CONNECTORS.filter((c) => !(c.kind === 'calendar' && boot.google.connected)).map((c) => (
            <CatalogCard key={c.kind} icon={c.icon} title={c.name} text={c.text} action={c.action} onClick={() => setConn(c.kind)} />
          ))}
        </div>
      </section>

      <HookInWizard
        open={wizard === 'in'}
        boot={boot}
        onClose={() => setWizard(null)}
        onCreated={() => {
          load()
          onDataChanged()
        }}
      />
      <HookOutWizard open={wizard === 'out'} hub={hub} onClose={() => setWizard(null)} onCreated={load} />
      <WhatsAppWizard
        open={wizard === 'wa'}
        hub={hub}
        boot={boot}
        onClose={() => setWizard(null)}
        onCreated={() => {
          load()
          onDataChanged()
        }}
      />
      <ImportWizard
        open={wizard === 'import'}
        boot={boot}
        onClose={() => setWizard(null)}
        onDone={() => {
          load()
          onDataChanged()
        }}
      />
      <ConnectorWizard
        kind={conn}
        hub={hub}
        boot={boot}
        onClose={() => setConn(null)}
        onCreated={() => {
          load()
          onDataChanged()
        }}
      />
      <IntegrationPanel integration={open} hub={hub} boot={boot} onClose={() => setOpenId(null)} onChanged={load} />
    </div>
  )
}

function CatalogCard({ icon: Icon, title, text, action, onClick, soon }: { icon: LucideIcon; title: string; text: string; action?: string; onClick?: () => void; soon?: boolean }) {
  return (
    <div className={`crm-int__card is-catalog ${soon ? 'is-soon' : ''}`}>
      <span className="crm-int__icon">
        <Icon size={18} />
      </span>
      <div className="crm-int__text">
        <b>
          {title} {soon && <span className="chip">Em breve</span>}
        </b>
        <small>{text}</small>
      </div>
      {!soon && (
        <button className="glass-btn glass-btn--primary crm-int__go" onClick={onClick}>
          {action} <ArrowRight size={14} />
        </button>
      )}
    </div>
  )
}

/* ── Receber dados por link ────────────────────────────────────────────── */

function howTo(preset: string, link: string): { steps: string[]; code?: string } {
  switch (preset) {
    case 'site':
      return {
        steps: [
          'Peça para quem cuida do seu site colocar este link como destino (action) do formulário de contato.',
          'Os campos podem ter qualquer nome — “nome”, “telefone”, “email”, “mensagem”… nós reconhecemos.',
          'Cada pessoa que preencher vira um contato com uma negociação no seu funil.',
        ],
        code: `<form action="${link}" method="POST">\n  <input name="nome" placeholder="Seu nome">\n  <input name="telefone" placeholder="WhatsApp">\n  <input name="email" placeholder="E-mail">\n  <textarea name="mensagem"></textarea>\n  <button>Enviar</button>\n</form>`,
      }
    case 'zapier':
      return { steps: ['No Zapier, crie um Zap e escolha a ação “Webhooks by Zapier” › “POST”.', 'Cole o link no campo URL.', 'Em “Data”, coloque os campos (nome, telefone, e-mail…) com os valores do seu gatilho.', 'Teste o Zap: o cliente aparece aqui.'] }
    case 'make':
      return { steps: ['No Make, adicione o módulo “HTTP” › “Make a request”.', 'Cole o link em URL e escolha o método POST, corpo JSON.', 'Mande os campos do cliente (nome, telefone, e-mail…).'] }
    case 'n8n':
      return { steps: ['No n8n, adicione o nó “HTTP Request”.', 'Método POST, cole o link em URL, corpo em JSON.', 'Mande os campos do cliente (nome, telefone, e-mail…).'] }
    case 'api':
      return {
        steps: ['Envie um POST em JSON (ou formulário) para o link.', 'Pode mandar um cliente ou uma lista de até 100.', 'A resposta diz o que foi criado ou atualizado.'],
        code: `curl -X POST "${link}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"nome":"Maria Souza","telefone":"11988887777","email":"maria@email.com","valor":"1500","mensagem":"Quero um orçamento"}'`,
      }
    default:
      return { steps: ['Cole este link no sistema que vai mandar os dados.', 'Ele precisa enviar um POST com os dados do cliente (nome, telefone, e-mail…).'] }
  }
}

function HookInWizard({ open, boot, onClose, onCreated }: { open: boolean; boot: Bootstrap; onClose: () => void; onCreated: () => void }) {
  const [step, setStep] = useState<'setup' | 'link'>('setup')
  const [preset, setPreset] = useState('site')
  const [name, setName] = useState('Formulário do meu site')
  const [createDeal, setCreateDeal] = useState(true)
  const [stageId, setStageId] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [link, setLink] = useState('')
  const [test, setTest] = useState<{ state: 'idle' | 'busy' | 'ok' | 'err'; msg?: string }>({ state: 'idle' })
  const [showCode, setShowCode] = useState(false)
  const { copied, copy } = useCopy()

  useEffect(() => {
    if (!open) return
    setStep('setup')
    setPreset('site')
    setName('Formulário do meu site')
    setCreateDeal(true)
    setStageId('')
    setSourceId(boot.sources.find((s) => s.name === 'Site')?.id ?? '')
    setError('')
    setLink('')
    setTest({ state: 'idle' })
    setShowCode(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const create = async () => {
    setBusy(true)
    setError('')
    try {
      const r = await integrations.create('webhook_in', name, { createDeal, stageId: stageId || undefined, sourceId: sourceId || undefined, preset })
      setLink(r.link ?? '')
      setStep('link')
      onCreated()
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const sendTest = async () => {
    setTest({ state: 'busy' })
    try {
      const res = await fetch(link, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...TEST_HEADERS },
        body: JSON.stringify({ nome: 'Cliente Teste (pode excluir)', telefone: '11900000000', email: 'teste@exemplo.com', mensagem: 'Teste do link de integração' }),
      })
      const j = await res.json()
      if (!res.ok) throw new Error(j?.error?.message ?? 'Falhou')
      setTest({ state: 'ok', msg: 'O link recebeu: “Cliente Teste (pode excluir)” entrou nos seus contatos.' })
      onCreated()
    } catch (err) {
      setTest({ state: 'err', msg: err instanceof Error ? err.message : 'Falhou' })
    }
  }

  const guide = howTo(preset, link)
  const stages = boot.pipelines[0]?.stages ?? []

  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropCloses={false}
      wide={step === 'link'}
      title={step === 'setup' ? 'Receber dados por link' : 'Seu link está pronto'}
      subtitle={step === 'setup' ? 'Tudo que chegar por ele vira contato (e negociação, se quiser).' : 'Copie e cole no sistema que vai mandar os dados.'}
      footer={
        step === 'setup' ? (
          <>
            <span className="crm-grow" />
            <button className="glass-btn glass-btn--primary" disabled={busy || !name.trim()} onClick={create}>
              {busy ? <Loader2 size={15} className="crm-spin" /> : <Link2 size={15} />} Criar meu link
            </button>
          </>
        ) : (
          <>
            <span className="crm-grow" />
            <button className="glass-btn glass-btn--primary" onClick={onClose}>
              <Check size={15} /> Concluir
            </button>
          </>
        )
      }
    >
      {error && <p className="crm-alert">{error}</p>}
      {step === 'setup' ? (
        <div className="crm-form">
          <ChipPicker
            label="De onde vêm os dados?"
            value={preset}
            allowNone={false}
            onChange={(v) => {
              setPreset(v)
              setName(PRESETS.find((p) => p.id === v)?.label ?? name)
            }}
            options={PRESETS.map((p) => ({ value: p.id, label: p.label }))}
          />
          <Input label="Nome desta conexão" value={name} onChange={setName} maxLength={80} hint="Aparece no histórico do cliente: “veio de …”." />
          <Toggle checked={createDeal} onChange={setCreateDeal} label="Criar uma negociação para cada cliente que chegar" />
          {createDeal && (
            <ChipPicker label="Em que etapa ela entra?" value={stageId || stages[0]?.id || ''} allowNone={false} onChange={setStageId} options={stages.map((s) => ({ value: s.id, label: s.name }))} />
          )}
          <ChipPicker label="Fonte (de onde veio o cliente)" value={sourceId} onChange={setSourceId} options={boot.sources.map((s) => ({ value: s.id, label: s.name }))} />
        </div>
      ) : (
        <div className="crm-form">
          <div className="crm-linkbox">
            <code>{link}</code>
            <button className="glass-btn glass-btn--primary" onClick={() => copy(link, 'link')}>
              {copied === 'link' ? <Check size={15} /> : <Copy size={15} />} {copied === 'link' ? 'Copiado!' : 'Copiar link'}
            </button>
          </div>
          <p className="crm-alert crm-alert--soft crm-alert--warn">
            <AlertTriangle size={14} /> Guarde este link: por segurança ele só aparece agora. Se perder, é só gerar outro na conexão.
          </p>
          <LocalLinkWarning link={link} />
          <ol className="crm-howto">
            {guide.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          {guide.code && (
            <div className="crm-code">
              <button className="crm-link" onClick={() => setShowCode((v) => !v)}>
                <ChevronDown size={13} style={{ rotate: showCode ? '180deg' : '0deg' }} /> Para quem programa: exemplo
              </button>
              {showCode && (
                <div className="crm-code__box">
                  <pre>{guide.code}</pre>
                  <button className="glass-btn glass-btn--icon" onClick={() => copy(guide.code!, 'code')} aria-label="Copiar exemplo">
                    {copied === 'code' ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                </div>
              )}
            </div>
          )}
          <div className="crm-testrow">
            <button className="glass-btn" onClick={sendTest} disabled={test.state === 'busy'}>
              {test.state === 'busy' ? <Loader2 size={15} className="crm-spin" /> : <Send size={15} />} Enviar um teste agora
            </button>
            {test.state === 'ok' && (
              <span className="crm-lookup is-ok">
                <CheckCircle2 size={14} /> {test.msg}
              </span>
            )}
            {test.state === 'err' && <span className="crm-lookup is-err">{test.msg}</span>}
          </div>
          {test.state === 'ok' && <p className="crm-hint">{TEST_NOTE}</p>}
        </div>
      )}
    </Modal>
  )
}

/* ── Avisar outro sistema ──────────────────────────────────────────────── */

function EventPicker({ hub, value, onChange }: { hub: Hub; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="crm-field">
      <span className="crm-field__label">Avisar quando…</span>
      <div className="crm-checks">
        {hub.events.map((e) => (
          <label key={e.type} className={`crm-check ${value.includes(e.type) ? 'is-on' : ''}`}>
            <input type="checkbox" checked={value.includes(e.type)} onChange={(ev) => onChange(ev.target.checked ? [...value, e.type] : value.filter((x) => x !== e.type))} />
            <span className="crm-check__box">{value.includes(e.type) && <Check size={12} strokeWidth={3} />}</span>
            {e.label}
          </label>
        ))}
      </div>
    </div>
  )
}

function HookOutWizard({ open, hub, onClose, onCreated }: { open: boolean; hub: Hub; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('Meu sistema')
  const [url, setUrl] = useState('')
  const [events, setEvents] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ field?: string; msg: string } | null>(null)
  const [created, setCreated] = useState<Integration | null>(null)
  const [test, setTest] = useState<{ state: 'idle' | 'busy' | 'ok' | 'err'; msg?: string }>({ state: 'idle' })

  useEffect(() => {
    if (!open) return
    setName('Meu sistema')
    setUrl('')
    setEvents(hub.events.filter((e) => e.default).map((e) => e.type))
    setError(null)
    setCreated(null)
    setTest({ state: 'idle' })
    // Only when the window opens: the hub refreshes every 15 s and must not wipe the typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const create = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await integrations.create('webhook_out', name, { url, events })
      setCreated(r.integration)
      onCreated()
    } catch (err) {
      setError({ field: (err as { field?: string }).field, msg: errMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropCloses={false}
      title={created ? 'Pronto! Já estamos avisando' : 'Avisar outro sistema'}
      subtitle={created ? 'A cada novidade no CRM, mandamos os dados para o endereço.' : 'Quando algo acontecer no CRM, mandamos os dados para o endereço que você indicar.'}
      footer={
        created ? (
          <>
            <span className="crm-grow" />
            <button className="glass-btn glass-btn--primary" onClick={onClose}>
              <Check size={15} /> Concluir
            </button>
          </>
        ) : (
          <>
            <span className="crm-grow" />
            <button className="glass-btn glass-btn--primary" disabled={busy || !url.trim() || !events.length} onClick={create}>
              {busy ? <Loader2 size={15} className="crm-spin" /> : <Bell size={15} />} Começar a avisar
            </button>
          </>
        )
      }
    >
      {!created ? (
        <div className="crm-form">
          <Input label="Nome desta conexão" value={name} onChange={setName} maxLength={80} />
          <Input
            label="Endereço (URL) que vai receber os avisos"
            value={url}
            onChange={setUrl}
            inputMode="url"
            placeholder="https://hooks.zapier.com/… ou o endereço do seu sistema"
            error={error?.field === 'url' ? error.msg : undefined}
            hint="No Zapier/Make/n8n é o link do gatilho “Webhook”. Se for o seu sistema, peça para quem programa."
          />
          <EventPicker hub={hub} value={events} onChange={setEvents} />
          {error && error.field !== 'url' && <p className="crm-alert">{error.msg}</p>}
        </div>
      ) : (
        <div className="crm-form">
          <div className="crm-testrow">
            <button
              className="glass-btn glass-btn--primary"
              disabled={test.state === 'busy'}
              onClick={async () => {
                setTest({ state: 'busy' })
                try {
                  const d = await integrations.test(created.id)
                  setTest(d.ok ? { state: 'ok', msg: `O endereço respondeu ${d.status}.` } : { state: 'err', msg: d.error })
                } catch (err) {
                  setTest({ state: 'err', msg: errMessage(err) })
                }
              }}
            >
              {test.state === 'busy' ? <Loader2 size={15} className="crm-spin" /> : <Send size={15} />} Enviar um aviso de teste
            </button>
            {test.state === 'ok' && (
              <span className="crm-lookup is-ok">
                <CheckCircle2 size={14} /> Chegou! {test.msg}
              </span>
            )}
            {test.state === 'err' && <span className="crm-lookup is-err">{test.msg}</span>}
          </div>
          <SecretBox secret={created.signingSecret ?? ''} />
        </div>
      )}
    </Modal>
  )
}

function SecretBox({ secret }: { secret: string }) {
  const [show, setShow] = useState(false)
  const { copied, copy } = useCopy()
  return (
    <div className="crm-code">
      <button className="crm-link" onClick={() => setShow((v) => !v)}>
        <ChevronDown size={13} style={{ rotate: show ? '180deg' : '0deg' }} /> Para quem programa: assinatura de segurança
      </button>
      {show && (
        <div className="crm-code__box crm-code__box--text">
          <p>
            Cada aviso vem com o cabeçalho <code>X-GapCore-Signature: sha256=…</code> (HMAC-SHA256 do corpo com esta chave). Confira para ter certeza de que veio do GapCore.
          </p>
          <div className="crm-linkbox">
            <code>{secret}</code>
            <button className="glass-btn" onClick={() => copy(secret, 's')}>
              {copied === 's' ? <Check size={14} /> : <Copy size={14} />} Copiar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Painel de uma conexão ─────────────────────────────────────────────── */

function IntegrationPanel({ integration: i, hub, boot, onClose, onChanged }: { integration: Integration | null; hub: Hub; boot: Bootstrap; onClose: () => void; onChanged: () => void }) {
  const { toast } = useShell()
  const [logs, setLogs] = useState<IntegrationLog[] | null>(null)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [newLink, setNewLink] = useState('')
  const [confirmRotate, setConfirmRotate] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [test, setTest] = useState<{ state: 'idle' | 'busy' | 'ok' | 'err'; msg?: string }>({ state: 'idle' })

  const id = i?.id
  useEffect(() => {
    setLogs(null)
    setError('')
    setNewLink('')
    setConfirmRotate(false)
    setConfirmDelete(false)
    setTest({ state: 'idle' })
    if (!id) return
    integrations.logs(id).then(setLogs).catch(() => setLogs([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    if (!i) return
    if (document.activeElement?.closest('.crm-drawer') == null) {
      setName(i.name)
      setUrl(i.config.url ?? '')
    }
    // How each field of the last delivery was read.
    if (i.kind === 'webhook_in' && i.lastSample) {
      integrations
        .preview(i.lastSample, i.config.fieldMap ?? {})
        .then((r) => setMapping(r.targets))
        .catch(() => {})
    } else setMapping({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i?.id, i?.lastEventAt])

  if (!i) return <Drawer open={false} onClose={onClose} label="Conexão">{null}</Drawer>

  const save = async (c: Parameters<typeof integrations.update>[1], ok?: string) => {
    setError('')
    try {
      await integrations.update(i.id, c)
      onChanged()
      if (ok) toast(ok)
    } catch (err) {
      setError(errMessage(err))
    }
  }

  const stages = boot.pipelines[0]?.stages ?? []

  return (
    <Drawer open={!!i} onClose={onClose} label={i.name}>
      <header className="crm-drawer__head">
        <div className="crm-drawer__titles">
          <span className={`crm-int__status ${connStatus(i).cls}`}>
            {connStatus(i).label} · {kindLabel(i)}
          </span>
          <input
            className="crm-drawer__title"
            value={name}
            aria-label="Nome da conexão"
            disabled={i.kind === 'import'}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && name !== i.name && save({ name })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
        </div>
        <button className="glass-btn glass-btn--icon" onClick={onClose} aria-label="Fechar">
          <X size={16} />
        </button>
      </header>

      {i.kind !== 'import' && (
        <div className="crm-drawer__actions">
          {i.status === 'active' ? (
            <button className="glass-btn" onClick={() => save({ status: 'paused' }, 'Conexão pausada')}>
              <Pause size={15} /> Pausar
            </button>
          ) : (
            <button className="glass-btn crm-btn-won" onClick={() => save({ status: 'active' }, 'Conexão ativada')}>
              <Play size={15} /> Ativar
            </button>
          )}
          {i.kind === 'webhook_out' && (
            <button
              className="glass-btn"
              disabled={test.state === 'busy'}
              onClick={async () => {
                setTest({ state: 'busy' })
                try {
                  const d = await integrations.test(i.id)
                  setTest(d.ok ? { state: 'ok', msg: `Chegou! (resposta ${d.status})` } : { state: 'err', msg: d.error })
                  integrations.logs(i.id).then(setLogs)
                } catch (err) {
                  setTest({ state: 'err', msg: errMessage(err) })
                }
              }}
            >
              {test.state === 'busy' ? <Loader2 size={15} className="crm-spin" /> : <Send size={15} />} Enviar teste
            </button>
          )}
          {test.state !== 'idle' && test.state !== 'busy' && <span className={`crm-lookup ${test.state === 'ok' ? 'is-ok' : 'is-err'}`}>{test.msg}</span>}
        </div>
      )}
      {i.lastError && i.kind === 'webhook_out' && i.failures > 0 && (
        <p className="crm-alert crm-alert--soft">
          <AlertTriangle size={14} /> Último problema: {i.lastError}. Tentamos de novo sozinhos; o que ficou para trás é enviado assim que voltar.
        </p>
      )}
      {error && <p className="crm-alert">{error}</p>}

      <div className="crm-drawer__body">
        {i.kind === 'whatsapp' && (
          <>
            {i.config.provider === 'waha' && (
              <section className="crm-sec">
                <h4 className="crm-sec__title">Conexão</h4>
                <QRConnect id={i.id} />
              </section>
            )}
            <section className="crm-sec">
              <h4 className="crm-sec__title">Testar</h4>
              <TestMessage id={i.id} />
            </section>
            <WhatsAppSettings i={i} save={(config, ok) => save({ config }, ok)} />
          </>
        )}

        {(TOKEN_KINDS.includes(i.kind) || (i.kind === 'whatsapp' && i.config.provider !== 'waha')) && (
          <section className="crm-sec">
            <h4 className="crm-sec__title">Link</h4>
              {newLink ? (
                <>
                  <LinkBox link={newLink} label="Copiar" />
                  <p className="crm-hint">Este é o novo link. Atualize-o onde o antigo estava colado.</p>
                </>
              ) : (
                <p className="crm-readonly">
                  {i.kind === 'calendar' ? hub.hookBase.replace('/api/hooks/', '/api/calendar/') : hub.hookBase}••••••••{i.tokenHint}
                </p>
              )}
              {!confirmRotate ? (
                <button className="crm-link" onClick={() => setConfirmRotate(true)}>
                  <RefreshCw size={13} /> Perdeu o link? Gerar um novo
                </button>
              ) : (
                <div className="crm-confirm">
                  <span>O link antigo vai parar de funcionar.</span>
                  <button className="glass-btn" onClick={() => setConfirmRotate(false)}>
                    Cancelar
                  </button>
                  <button
                    className="glass-btn glass-btn--primary"
                    onClick={async () => {
                      try {
                        const r = await integrations.rotate(i.id)
                        setNewLink(r.link)
                        setConfirmRotate(false)
                        onChanged()
                      } catch (err) {
                        setError(errMessage(err))
                      }
                    }}
                  >
                    Gerar novo link
                  </button>
                </div>
              )}
          </section>
        )}

        {(i.kind === 'webhook_in' || i.kind === 'whatsapp') && (
          <>
            <section className="crm-sec">
              <h4 className="crm-sec__title">O que fazer com cada cliente {i.kind === 'whatsapp' && 'novo'}</h4>
              <Toggle checked={i.config.createDeal !== false} onChange={(v) => save({ config: { createDeal: v } })} label="Criar uma negociação" />
              {i.config.createDeal !== false && (
                <ChipPicker
                  label="Etapa"
                  value={i.config.stageId || stages[0]?.id || ''}
                  allowNone={false}
                  onChange={(v) => save({ config: { stageId: v } })}
                  options={stages.map((s) => ({ value: s.id, label: s.name }))}
                />
              )}
              <ChipPicker label="Fonte" value={i.config.sourceId ?? ''} onChange={(v) => save({ config: { sourceId: v } })} options={boot.sources.map((s) => ({ value: s.id, label: s.name }))} />
            </section>
            {i.kind === 'webhook_in' && (
            <section className="crm-sec">
              <h4 className="crm-sec__title">Como entendemos os campos</h4>
              {!i.lastSample ? (
                <p className="crm-muted">Assim que chegar o primeiro envio, mostramos aqui como cada campo foi lido — e você pode ajustar.</p>
              ) : (
                <div className="crm-map crm-map--compact">
                  {Object.entries(i.lastSample).map(([key, val]) => (
                    <div key={key} className={`crm-map__row ${mapping[key] === 'ignore' ? 'is-off' : ''}`}>
                      <b title={key}>{key}</b>
                      <span className="crm-map__sample">{val}</span>
                      <GlassSelect
                        variant="chip"
                        value={i.config.fieldMap?.[key] ?? mapping[key] ?? ''}
                        aria-label={`Destino do campo ${key}`}
                        onChange={(v) => {
                          const fieldMap = { ...(i.config.fieldMap ?? {}), [key]: v }
                          save({ config: { fieldMap: fieldMap as Record<string, FieldTarget> } }, 'Mapeamento salvo — vale para os próximos envios')
                        }}
                        options={[{ value: '', label: TARGET_LABEL[''] }, ...hub.targets.map((t) => ({ value: t, label: TARGET_LABEL[t] }))]}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
            )}
          </>
        )}

        {isConnector(i.kind) && <ConnectorSettings i={i} hub={hub} boot={boot} save={save} newLink={newLink} />}

        {i.kind === 'webhook_out' && (
          <section className="crm-sec">
            <h4 className="crm-sec__title">Para onde e quando</h4>
            <Input label="Endereço (URL)" value={url} onChange={setUrl} inputMode="url" onBlur={() => url !== i.config.url && save({ config: { url } }, 'Endereço salvo')} />
            <EventPicker hub={hub} value={i.config.events ?? []} onChange={(events) => events.length && save({ config: { events } })} />
            <SecretBox secret={i.signingSecret ?? ''} />
          </section>
        )}

        <section className="crm-sec">
          <h4 className="crm-sec__title">{i.kind === 'webhook_out' ? 'Últimos avisos' : i.kind === 'calendar' || i.kind === 'site' ? 'Registro' : 'Últimos recebimentos'}</h4>
          <ol className="crm-logs">
            {logs?.map((l) => (
              <li key={l.id} className={l.ok ? 'is-ok' : 'is-err'}>
                {l.ok ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                <div>
                  <p>{l.summary}</p>
                  <small>{ago(l.createdAt)}</small>
                </div>
              </li>
            ))}
            {logs?.length === 0 && <li className="crm-muted">Nada ainda.</li>}
          </ol>
        </section>
      </div>

      {i.kind !== 'import' && (
        <footer className="crm-drawer__foot">
          <small className="crm-muted">Criada em {new Date(i.createdAt).toLocaleDateString('pt-BR')}</small>
          {!confirmDelete ? (
            <button className="glass-btn crm-btn-danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 size={14} /> Remover conexão
            </button>
          ) : (
            <div className="crm-confirm">
              <span>Os dados que já entraram continuam no CRM.</span>
              <button className="glass-btn" onClick={() => setConfirmDelete(false)}>
                Cancelar
              </button>
              <button
                className="glass-btn crm-btn-lost"
                onClick={async () => {
                  try {
                    await integrations.remove(i.id)
                    onClose()
                    onChanged()
                    toast('Conexão removida')
                  } catch (err) {
                    setError(errMessage(err))
                  }
                }}
              >
                Remover
              </button>
            </div>
          )}
        </footer>
      )}
    </Drawer>
  )
}
