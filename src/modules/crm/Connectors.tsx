import { useEffect, useState } from 'react'
import {
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Loader2,
  Mail,
  Megaphone,
  NotebookPen,
  RefreshCw,
  Send,
  type LucideIcon,
} from 'lucide-react'
import { Toggle } from '@/shell/login/controls'
import { integrations, type Bootstrap, type Hub, type Integration, type IntegrationKind, type SiteStats } from './api'
import { GoogleAgendaCard } from './google'
import { ChipPicker, errMessage, Input, Modal, Select } from './ui'

export type ConnectorKind = 'meta_leads' | 'calendar' | 'gsheet' | 'notes_in' | 'email_in' | 'site'

export const CONNECTORS: {
  kind: ConnectorKind
  name: string
  text: string
  icon: LucideIcon
  action: string
  label: string
}[] = [
  {
    kind: 'meta_leads',
    name: 'Instagram e Facebook',
    text: 'Leads dos anúncios (formulários de cadastro) entram sozinhos no funil.',
    icon: Megaphone,
    action: 'Conectar',
    label: 'Leads do Facebook e Instagram',
  },
  {
    kind: 'calendar',
    name: 'Google Agenda',
    text: 'Cada tarefa vira evento no seu Google Agenda, com link do Meet e convite por e-mail para o cliente.',
    icon: CalendarDays,
    action: 'Conectar',
    label: 'Agenda (Google, Outlook, iPhone)',
  },
  {
    kind: 'gsheet',
    name: 'Google Planilhas',
    text: 'Uma planilha sincronizada: cada linha nova vira cliente, sem você fazer nada.',
    icon: FileSpreadsheet,
    action: 'Sincronizar',
    label: 'Planilha sincronizada',
  },
  {
    kind: 'notes_in',
    name: 'Notion e Google Keep',
    text: 'Anotações de outros apps vão para o histórico do cliente certo.',
    icon: NotebookPen,
    action: 'Conectar',
    label: 'Anotações de outros apps',
  },
  {
    kind: 'email_in',
    name: 'E-mail (Gmail, Outlook)',
    text: 'E-mails trocados com o cliente aparecem na conversa e no histórico.',
    icon: Mail,
    action: 'Conectar',
    label: 'E-mails no histórico',
  },
  {
    kind: 'site',
    name: 'Métricas do site',
    text: 'Visitas, páginas mais vistas e de onde vem seu público, ao lado das vendas.',
    icon: BarChart3,
    action: 'Instalar',
    label: 'Métricas do site',
  },
]
export const isConnector = (k: string): k is ConnectorKind => CONNECTORS.some((c) => c.kind === k)
export const connector = (k: string) => CONNECTORS.find((c) => c.kind === k)!

/** The tracking snippet for "Métricas do site". */
export function siteSnippet(link: string) {
  return `<!-- GapCore: métricas do site -->
<script>
(function(){var L="${link}",k="gc_vid",v;try{v=localStorage.getItem(k)}catch(e){}
if(!v){v=Math.random().toString(36).slice(2)+Date.now().toString(36);try{localStorage.setItem(k,v)}catch(e){}}
var q=new URLSearchParams(location.search);
var d=JSON.stringify({v:v,p:location.pathname,r:document.referrer,us:q.get("utm_source")||"",um:q.get("utm_medium")||"",uc:q.get("utm_campaign")||""});
if(navigator.sendBeacon){navigator.sendBeacon(L,new Blob([d],{type:"text/plain"}))}else{fetch(L,{method:"POST",body:d,keepalive:true,mode:"no-cors"})}
document.addEventListener("submit",function(e){var f=e.target;if(f&&f.querySelector&&!f.querySelector("[name=gc_visitor]")){var i=document.createElement("input");i.type="hidden";i.name="gc_visitor";i.value=v;f.appendChild(i)}},true)})();
</script>`
}

function guide(kind: ConnectorKind, link: string, i?: Integration): { steps: string[]; code?: string } {
  switch (kind) {
    case 'meta_leads':
      return {
        steps: [
          'Jeito fácil (sem programar): no Zapier ou Make, use o gatilho “Facebook Lead Ads › New Lead” e a ação “Webhooks › POST” para este link. Pronto.',
          'Jeito direto: em developers.facebook.com, no seu app, adicione “Webhooks” › objeto “Page” › campo “leadgen”.',
          `URL de retorno: este link. Token de verificação: ${i?.config.verifyToken ?? '(aparece depois de criar)'}.`,
          'Cole abaixo o token de acesso da Página (permissão leads_retrieval) para buscarmos os dados de cada lead.',
          'Instagram usa os mesmos formulários: leads dos anúncios no Instagram chegam pelo mesmo caminho.',
        ],
      }
    case 'calendar':
      return {
        steps: [
          'Google Agenda (no computador): “Outras agendas” › “+” › “Do URL” › cole o link › “Adicionar agenda”.',
          'Outlook: “Adicionar calendário” › “Assinar da Web” › cole o link.',
          'iPhone: Ajustes › Calendário › Contas › Adicionar conta › Outra › “Adicionar calendário assinado”.',
          'Pronto: tarefas novas aparecem sozinhas (o Google atualiza a cada poucas horas; Outlook e iPhone, mais rápido).',
        ],
      }
    case 'gsheet':
      return {
        steps: [
          'No Google Planilhas: “Compartilhar” › “Qualquer pessoa com o link” pode ver.',
          'A primeira linha deve ter os nomes das colunas (Nome, Telefone, E-mail, Empresa…). Nós reconhecemos sozinhos.',
          'Cada linha nova ou alterada entra no CRM; linhas repetidas não duplicam clientes.',
        ],
      }
    case 'notes_in':
      return {
        steps: [
          'No Zapier ou Make, escolha o gatilho do app de anotações (ex.: Notion › “New Database Item”).',
          'Ação “Webhooks › POST” para este link, mandando o telefone ou e-mail do cliente e o texto da anotação.',
          'Google Keep não tem integração oficial: use o botão “Enviar” do Keep para o seu e-mail e conecte o e-mail, ou um Atalho do celular que faça o POST.',
          'A anotação aparece no histórico do cliente certo (se ele não existir, é cadastrado).',
        ],
        code: `curl -X POST "${link}" -H "Content-Type: application/json" \\\n  -d '{"telefone":"11988887777","titulo":"Reunião de hoje","nota":"Quer o plano anual, ligar sexta."}'`,
      }
    case 'email_in':
      return {
        steps: [
          'No Zapier ou Make, gatilho “Gmail › New Email” (ou “Outlook › New Email”), se quiser filtrando por marcador.',
          'Ação “Webhooks › POST” para este link com os campos from, to, subject e body.',
          'E-mails recebidos e enviados aparecem na conversa do cliente; quem escreve pela primeira vez vira contato.',
          'Para enviar e-mails de dentro do CRM, abra o contato › Conversas › E-mail.',
        ],
        code: `curl -X POST "${link}" -H "Content-Type: application/json" \\\n  -d '{"from":"Maria <maria@cliente.com>","to":"voce@suaempresa.com","subject":"Orçamento","body":"Olá! Pode me mandar o valor?"}'`,
      }
    case 'site':
      return {
        steps: [
          'Copie o código abaixo e cole no seu site, antes do </head> (ou peça para quem cuida do site).',
          'No WordPress, Wix ou similar: use a opção “Código personalizado / Inserir no cabeçalho”.',
          'Os formulários do site que mandam dados para o GapCore passam a ligar cada visitante ao cliente.',
        ],
        code: siteSnippet(link),
      }
  }
}

function useCopy() {
  const [copied, setCopied] = useState('')
  return {
    copied,
    copy: (text: string, key = 'x') =>
      navigator.clipboard?.writeText(text).then(() => {
        setCopied(key)
        window.setTimeout(() => setCopied(''), 1600)
      }),
  }
}

export function LinkBox({ link, label = 'Copiar link' }: { link: string; label?: string }) {
  const { copied, copy } = useCopy()
  return (
    <div className="crm-linkbox">
      <code>{link}</code>
      <button className="glass-btn glass-btn--primary" onClick={() => copy(link, 'l')}>
        {copied === 'l' ? <Check size={15} /> : <Copy size={15} />} {copied === 'l' ? 'Copiado!' : label}
      </button>
    </div>
  )
}

function CodeBox({ code }: { code: string }) {
  const { copied, copy } = useCopy()
  return (
    <div className="crm-code__box">
      <pre>{code}</pre>
      <button className="glass-btn glass-btn--icon" onClick={() => copy(code, 'c')} aria-label="Copiar código">
        {copied === 'c' ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  )
}

/** Marks the sample as a test: the server logs it but doesn't count it as received. */
export const TEST_HEADERS = { 'X-GapCore-Test': '1' }

export const TEST_NOTE =
  'Isso confirma só o lado do GapCore. A conexão fica “Ativa” quando chegar o primeiro envio de verdade — até lá ela aparece como “Aguardando”.'

const isLocalLink = (link: string) => /^https?:\/\/(localhost|127\.|\[::1\]|0\.0\.0\.0)/i.test(link)

/** Facebook, Zapier and Make can't reach a link on this computer. */
export function LocalLinkWarning({ link }: { link: string }) {
  if (!isLocalLink(link)) return null
  return (
    <p className="crm-alert crm-alert--soft crm-alert--warn">
      Este link aponta para o seu computador (localhost): o Facebook, o Zapier e o Make não conseguem chegar nele. Ele só recebe de verdade na
      versão publicada do GapCore.
    </p>
  )
}

/** Sends a sample to the link so people see the GapCore side working. */
async function sendSample(kind: ConnectorKind, link: string) {
  const body =
    kind === 'site'
      ? {
          v: 'teste-' + Date.now().toString(36),
          p: '/teste-gapcore',
          r: 'https://www.google.com/',
          us: '',
          um: '',
          uc: '',
        }
      : kind === 'notes_in'
        ? {
            nome: 'Cliente Teste (pode excluir)',
            email: 'teste@exemplo.com',
            titulo: 'Anotação de teste',
            nota: 'Veio do teste da integração de anotações.',
          }
        : kind === 'email_in'
          ? {
              from: 'Cliente Teste (pode excluir) <teste@exemplo.com>',
              to: 'voce@empresa.com',
              subject: 'E-mail de teste',
              body: 'Este e-mail de teste entrou pelo link.',
            }
          : {
              entry: [
                {
                  changes: [
                    {
                      field: 'leadgen',
                      value: {
                        leadgen_id: 'teste-' + Date.now(),
                        field_data: [
                          {
                            name: 'full_name',
                            values: ['Cliente Teste (pode excluir)'],
                          },
                          { name: 'phone_number', values: ['+5511900000000'] },
                          { name: 'email', values: ['teste@exemplo.com'] },
                        ],
                      },
                    },
                  ],
                },
              ],
            }
  const res = await fetch(link, {
    method: 'POST',
    headers: {
      'Content-Type': kind === 'site' ? 'text/plain' : 'application/json',
      ...TEST_HEADERS,
    },
    body: JSON.stringify(body),
  })
  const j = await res.json().catch(() => null)
  if (!res.ok) throw new Error(j?.error?.message ?? 'Falhou')
  if (j?.errors?.length) throw new Error(j.errors[0])
}

const SAMPLE_OK: Record<string, string> = {
  site: 'Uma visita de teste foi registrada.',
  notes_in: 'A anotação entrou em “Cliente Teste (pode excluir)”.',
  email_in: 'O e-mail entrou na conversa de “Cliente Teste (pode excluir)”.',
  meta_leads: 'O GapCore recebeu um lead de teste: “Cliente Teste (pode excluir)”.',
}

// What the test does NOT check, per connector.
const SAMPLE_NOTE: Partial<Record<ConnectorKind, string>> = {
  meta_leads:
    'Isso não testa o Facebook nem o Instagram: o lead de teste foi criado pelo próprio GapCore. A conexão fica “Ativa” quando chegar o primeiro lead de um anúncio de verdade — até lá ela aparece como “Aguardando 1º lead”.',
}

function TestButton({ kind, link }: { kind: ConnectorKind; link: string }) {
  const [st, setSt] = useState<{
    s: 'idle' | 'busy' | 'ok' | 'err'
    msg?: string
  }>({ s: 'idle' })
  if (kind === 'calendar' || kind === 'gsheet') return null
  return (
    <>
    <div className="crm-testrow">
      <button
        className="glass-btn"
        disabled={st.s === 'busy'}
        onClick={async () => {
          setSt({ s: 'busy' })
          try {
            await sendSample(kind, link)
            setSt({ s: 'ok', msg: SAMPLE_OK[kind] })
          } catch (err) {
            setSt({
              s: 'err',
              msg: err instanceof Error ? err.message : 'Falhou',
            })
          }
        }}
      >
        {st.s === 'busy' ? <Loader2 size={15} className="crm-spin" /> : <Send size={15} />} Enviar um teste agora
      </button>
      {st.s === 'ok' && (
        <span className="crm-lookup is-ok">
          <CheckCircle2 size={14} /> {st.msg}
        </span>
      )}
      {st.s === 'err' && <span className="crm-lookup is-err">{st.msg}</span>}
    </div>
    {st.s === 'ok' && kind !== 'site' && <p className="crm-hint">{SAMPLE_NOTE[kind] ?? TEST_NOTE}</p>}
    </>
  )
}

/** Assistente de cada conector: configurar → link + passo a passo + teste. */
export function ConnectorWizard({
  kind,
  hub,
  boot,
  onClose,
  onCreated,
}: {
  kind: ConnectorKind | null
  hub: Hub
  boot: Bootstrap
  onClose: () => void
  onCreated: () => void
}) {
  const [name, setName] = useState('')
  const [createDeal, setCreateDeal] = useState(true)
  const [stageId, setStageId] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [url, setUrl] = useState('')
  const [token, setToken] = useState('')
  const [scope, setScope] = useState<'mine' | 'team'>('mine')
  const [site, setSite] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [made, setMade] = useState<{ link: string; i: Integration } | null>(null)
  const [gStatus, setGStatus] = useState(boot.google)
  useEffect(() => setGStatus(boot.google), [boot.google])

  useEffect(() => {
    if (!kind) return
    const c = connector(kind)
    setName(c.label)
    setCreateDeal(kind === 'meta_leads' || kind === 'gsheet')
    setStageId('')
    const src = kind === 'meta_leads' ? 'Instagram' : kind === 'gsheet' ? '' : ''
    setSourceId(boot.sources.find((s) => s.name === src)?.id ?? '')
    setUrl('')
    setToken('')
    setScope('mine')
    setSite('')
    setError('')
    setMade(null)
  }, [kind, boot.sources])

  if (!kind)
    return (
      <Modal open={false} onClose={onClose} title="">
        {null}
      </Modal>
    )
  const c = connector(kind)
  const stages = boot.pipelines[0]?.stages ?? []
  const leadKinds = kind === 'meta_leads' || kind === 'gsheet' || kind === 'email_in'

  const create = async () => {
    setBusy(true)
    setError('')
    const config: Record<string, unknown> = {}
    if (leadKinds || kind === 'notes_in')
      Object.assign(config, {
        createDeal,
        stageId: stageId || undefined,
        sourceId: sourceId || undefined,
      })
    if (kind === 'meta_leads' && token) config.accessToken = token
    if (kind === 'gsheet') config.url = url
    if (kind === 'calendar') config.scope = scope
    if (kind === 'site') config.site = site
    try {
      const r = await integrations.create(kind as IntegrationKind, name, config as Integration['config'])
      setMade({ link: r.link ?? '', i: r.integration })
      onCreated()
    } catch (err) {
      setError(errMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const g = made ? guide(kind, made.link, made.i) : guide(kind, '…')
  // With Google connected, what's left here is the optional link.
  const action = kind === 'calendar' && gStatus.connected ? 'Gerar link da agenda' : c.action
  return (
    <Modal
      open={!!kind}
      onClose={onClose}
      backdropCloses={false}
      wide={!!made}
      title={made ? (kind === 'gsheet' ? 'Planilha conectada!' : 'Pronto! Agora é só colar') : c.name}
      subtitle={made ? (kind === 'gsheet' ? 'A primeira sincronização já começou.' : 'Siga o passo a passo — leva uns 2 minutos.') : c.text}
      footer={
        <>
          <span className="crm-grow" />
          {made ? (
            <button className="glass-btn glass-btn--primary" onClick={onClose}>
              <Check size={15} /> Concluir
            </button>
          ) : (
            <button className="glass-btn glass-btn--primary" disabled={busy || !name.trim() || (kind === 'gsheet' && !url.trim())} onClick={create}>
              {busy ? <Loader2 size={15} className="crm-spin" /> : <c.icon size={15} />} {action}
            </button>
          )}
        </>
      }
    >
      {error && <p className="crm-alert">{error}</p>}
      {!made ? (
        <div className="crm-form">
          {kind === 'calendar' && (
            <>
              <h4 className="crm-sec__title">1. Sua conta Google — eventos de verdade, com Meet e convites</h4>
              <GoogleAgendaCard status={gStatus} onChange={setGStatus} />
              <p className="crm-hint">Cada pessoa da equipe conecta a própria agenda (também dá para conectar na hora de agendar uma tarefa).</p>
              <h4 className="crm-sec__title">2. Opcional: link da agenda para Outlook e iPhone</h4>
              <p className="crm-hint">Um link que mostra as tarefas do CRM em qualquer aplicativo de agenda (só leitura). Clique em “{action}” abaixo para gerar.</p>
            </>
          )}
          {kind === 'gsheet' && (
            <Input
              label="Link da planilha"
              value={url}
              onChange={setUrl}
              inputMode="url"
              placeholder="https://docs.google.com/spreadsheets/d/…"
              autoFocus
              hint="Também funciona com qualquer arquivo CSV publicado na internet."
            />
          )}
          {kind === 'calendar' && boot.seesAll && (
            <ChipPicker
              label="Quais tarefas?"
              value={scope}
              allowNone={false}
              onChange={(v) => setScope(v as 'mine' | 'team')}
              options={[
                { value: 'mine', label: 'Só as minhas' },
                { value: 'team', label: 'De toda a equipe' },
              ]}
            />
          )}
          {kind === 'site' && (
            <Input label="Endereço do seu site (opcional)" value={site} onChange={setSite} inputMode="url" placeholder="www.minhaempresa.com.br" />
          )}
          {kind === 'meta_leads' && (
            <Input
              label="Token de acesso da Página (opcional)"
              value={token}
              onChange={setToken}
              placeholder="EAAB…"
              hint="Só é preciso no jeito direto (sem Zapier/Make). Dá para colar depois."
            />
          )}
          <Input label="Nome desta conexão" value={name} onChange={setName} maxLength={80} />
          {(leadKinds || kind === 'notes_in') && (
            <>
              <Toggle
                checked={createDeal}
                onChange={setCreateDeal}
                label={kind === 'email_in' ? 'Criar negociação para quem escrever pela primeira vez' : 'Criar uma negociação para cada cliente novo'}
              />
              {createDeal && (
                <ChipPicker
                  label="Em que etapa ela entra?"
                  value={stageId || stages[0]?.id || ''}
                  allowNone={false}
                  onChange={setStageId}
                  options={stages.map((s) => ({ value: s.id, label: s.name }))}
                />
              )}
              <ChipPicker
                label="Fonte"
                value={sourceId}
                onChange={setSourceId}
                options={boot.sources.map((s) => ({
                  value: s.id,
                  label: s.name,
                }))}
              />
            </>
          )}
          <ol className="crm-howto">
            {g.steps.map((s, n) => (
              <li key={n}>{s}</li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="crm-form">
          {made.link && <LinkBox link={made.link} />}
          {made.link && <p className="crm-hint">Guarde este link: por segurança ele só aparece agora. Se perder, gere outro na conexão.</p>}
          {made.link && kind !== 'calendar' && <LocalLinkWarning link={made.link} />}
          <ol className="crm-howto">
            {g.steps.map((s, n) => (
              <li key={n}>{s}</li>
            ))}
          </ol>
          {g.code && <CodeBox code={g.code} />}
          {made.link && <TestButton kind={kind} link={made.link} />}
          {kind === 'calendar' && (
            <a className="crm-link" href={made.link} download="agenda-gapcore.ics">
              Baixar o arquivo da agenda (.ics)
            </a>
          )}
          {kind === 'gsheet' && <SheetSync id={made.i.id} />}
          <p className="crm-muted">{hub.integrations.length >= 0 && 'Você acompanha tudo em “Suas conexões”.'}</p>
        </div>
      )}
    </Modal>
  )
}

function SheetSync({ id }: { id: string }) {
  const [st, setSt] = useState<{
    s: 'idle' | 'busy' | 'ok' | 'err'
    msg?: string
  }>({ s: 'idle' })
  return (
    <div className="crm-testrow">
      <button
        className="glass-btn"
        disabled={st.s === 'busy'}
        onClick={async () => {
          setSt({ s: 'busy' })
          try {
            const r = await integrations.sync(id)
            setSt({
              s: 'ok',
              msg: `${r.rows} ${r.rows === 1 ? 'linha' : 'linhas'}: ${r.new} novas, ${r.updated} atualizadas, ${r.skipped} sem mudança${r.errors ? `, ${r.errors} com erro` : ''}.`,
            })
          } catch (err) {
            setSt({ s: 'err', msg: errMessage(err) })
          }
        }}
      >
        {st.s === 'busy' ? <Loader2 size={15} className="crm-spin" /> : <RefreshCw size={15} />} Sincronizar agora
      </button>
      {st.s === 'ok' && (
        <span className="crm-lookup is-ok">
          <CheckCircle2 size={14} /> {st.msg}
        </span>
      )}
      {st.s === 'err' && <span className="crm-lookup is-err">{st.msg}</span>}
    </div>
  )
}

function SiteStatsBox({ id }: { id: string }) {
  const [st, setSt] = useState<SiteStats | null>(null)
  useEffect(() => {
    integrations
      .siteStats(id)
      .then(setSt)
      .catch(() => setSt(null))
  }, [id])
  if (!st) return <p className="crm-muted">Carregando…</p>
  const max = Math.max(1, ...st.days.map((d) => d.visits))
  return (
    <div className="crm-site">
      <div className="crm-site__nums">
        <span>
          <b>{st.visits.toLocaleString('pt-BR')}</b> visitas
        </span>
        <span>
          <b>{st.visitors.toLocaleString('pt-BR')}</b> pessoas
        </span>
        <span>
          <b>{st.leads}</b> viraram contato
        </span>
      </div>
      <div className="crm-rep__cols crm-site__cols" aria-label="Visitas por dia nos últimos 30 dias">
        {st.days.map((d) => (
          <div
            key={d.date}
            className="crm-rep__col"
            title={`${new Date(`${d.date}T12:00:00`).toLocaleDateString('pt-BR')}: ${d.visits} visitas, ${d.visitors} pessoas`}
          >
            <span className="crm-rep__colfill" style={{ height: `${(d.visits / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="crm-site__lists">
        <div>
          <h5>Páginas mais vistas</h5>
          {st.pages.length === 0 && <p className="crm-muted">Nada ainda.</p>}
          {st.pages.map((p) => (
            <p key={p.name}>
              <span>{p.name}</span> <b>{p.count}</b>
            </p>
          ))}
        </div>
        <div>
          <h5>De onde vieram</h5>
          {st.sources.length === 0 && <p className="crm-muted">Nada ainda.</p>}
          {st.sources.map((p) => (
            <p key={p.name}>
              <span>{p.name}</span> <b>{p.count}</b>
            </p>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Extra sections of a connector inside its panel. */
export function ConnectorSettings({
  i,
  hub,
  boot,
  save,
  newLink,
}: {
  i: Integration
  hub: Hub
  boot: Bootstrap
  save: (c: Parameters<typeof integrations.update>[1], ok?: string) => Promise<void>
  newLink: string
}) {
  const kind = i.kind as ConnectorKind
  const [url, setUrl] = useState(i.config.url ?? '')
  const [token, setToken] = useState('')
  const [secret, setSecret] = useState('')
  const [site, setSite] = useState(i.config.site ?? '')
  const link = newLink || ''
  const g = guide(kind, link || '(seu link)', i)
  const stages = boot.pipelines[0]?.stages ?? []
  return (
    <>
      {kind === 'site' && (
        <section className="crm-sec">
          <h4 className="crm-sec__title">Últimos 30 dias</h4>
          <SiteStatsBox id={i.id} />
        </section>
      )}
      {kind === 'gsheet' && (
        <section className="crm-sec">
          <h4 className="crm-sec__title">Planilha</h4>
          <Input
            label="Link da planilha"
            value={url}
            onChange={setUrl}
            inputMode="url"
            onBlur={() => url !== i.config.url && save({ config: { url } }, 'Link salvo')}
          />
          <Select
            label="Sincronizar a cada"
            value={String(i.config.intervalMin ?? 15)}
            empty={null}
            onChange={(v) => save({ config: { intervalMin: Number(v) } }, 'Frequência salva')}
            options={[
              { value: '5', label: '5 minutos' },
              { value: '15', label: '15 minutos' },
              { value: '60', label: '1 hora' },
              { value: '360', label: '6 horas' },
              { value: '1440', label: '1 dia' },
            ]}
          />
          {i.lastError && <p className="crm-alert crm-alert--soft">Último problema: {i.lastError}</p>}
          <SheetSync id={i.id} />
        </section>
      )}
      {kind === 'calendar' && (
        <section className="crm-sec">
          <h4 className="crm-sec__title">Sua conta Google</h4>
          <GoogleAgendaCard status={boot.google} />
        </section>
      )}
      {kind === 'calendar' && boot.seesAll && (
        <section className="crm-sec">
          <h4 className="crm-sec__title">O que aparece no link da agenda</h4>
          <ChipPicker
            label="Tarefas"
            value={i.config.scope ?? 'mine'}
            allowNone={false}
            onChange={(v) => save({ config: { scope: v as 'mine' | 'team' } })}
            options={[
              { value: 'mine', label: 'Só as de quem criou' },
              { value: 'team', label: 'De toda a equipe' },
            ]}
          />
          <Toggle checked={!!i.config.done} onChange={(v) => save({ config: { done: v } })} label="Mostrar também as concluídas" />
        </section>
      )}
      {kind === 'meta_leads' && (
        <section className="crm-sec">
          <h4 className="crm-sec__title">Meta (jeito direto)</h4>
          <p className="crm-readonly">Token de verificação: {i.config.verifyToken}</p>
          <Input
            label="Token de acesso da Página"
            value={token}
            onChange={setToken}
            placeholder={i.config.accessToken ? 'Guardado — cole outro para trocar' : 'EAAB…'}
            onBlur={() => token && save({ config: { accessToken: token } }, 'Token salvo').then(() => setToken(''))}
          />
          <Input
            label="Chave secreta do app (opcional, confere a assinatura)"
            value={secret}
            onChange={setSecret}
            onBlur={() => secret && save({ config: { appSecret: secret } }, 'Chave salva').then(() => setSecret(''))}
            placeholder={i.config.appSecret ? 'Guardada — cole outra para trocar' : 'App Secret'}
          />
        </section>
      )}
      {kind === 'site' && (
        <section className="crm-sec">
          <h4 className="crm-sec__title">Site</h4>
          <Input
            label="Endereço do site"
            value={site}
            onChange={setSite}
            inputMode="url"
            onBlur={() => site !== (i.config.site ?? '') && save({ config: { site } }, 'Salvo')}
          />
        </section>
      )}
      {(kind === 'meta_leads' || kind === 'email_in' || kind === 'notes_in') && (
        <section className="crm-sec">
          <h4 className="crm-sec__title">Cada cliente novo</h4>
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
          <ChipPicker
            label="Fonte"
            value={i.config.sourceId ?? ''}
            onChange={(v) => save({ config: { sourceId: v } })}
            options={boot.sources.map((s) => ({ value: s.id, label: s.name }))}
          />
        </section>
      )}
      {kind === 'gsheet' && (
        <section className="crm-sec">
          <h4 className="crm-sec__title">Cada cliente novo da planilha</h4>
          <Toggle checked={i.config.createDeal !== false} onChange={(v) => save({ config: { createDeal: v } })} label="Criar uma negociação" />
          <ChipPicker
            label="Fonte"
            value={i.config.sourceId ?? ''}
            onChange={(v) => save({ config: { sourceId: v } })}
            options={boot.sources.map((s) => ({ value: s.id, label: s.name }))}
          />
        </section>
      )}
      <section className="crm-sec">
        <h4 className="crm-sec__title">Como configurar</h4>
        <ol className="crm-howto">
          {g.steps.map((s, n) => (
            <li key={n}>{s}</li>
          ))}
        </ol>
        {link && g.code && <CodeBox code={g.code} />}
        {!link && g.code && <p className="crm-hint">O código usa o seu link. Gere um novo link acima para ver o código completo.</p>}
        {link && kind !== 'calendar' && <LocalLinkWarning link={link} />}
        {link && <TestButton kind={kind} link={link} />}
        {hub.hookBase && null}
      </section>
    </>
  )
}
