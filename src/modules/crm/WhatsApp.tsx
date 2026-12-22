import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, Code2, Copy, Loader2, LogOut, QrCode, RefreshCw, Send, ShieldCheck, Smartphone, Zap } from 'lucide-react'
import { Toggle } from '@/shell/login/controls'
import { GlassSelect } from '@/ui/GlassSelect'
import { digits, formatPhone, integrations, type Bootstrap, type Hub, type Integration, type WAState } from './api'
import { ChipPicker, errMessage, Input, Modal, TextArea } from './ui'

type Provider = 'waha' | 'meta' | 'custom'

const PRESETS: Record<string, { label: string; url: string; headers: string; body: string; note: string }> = {
  evolution: {
    label: 'Evolution API',
    url: 'https://SEU-SERVIDOR/message/sendText/SUA-INSTANCIA',
    headers: 'apikey: SUA-CHAVE',
    body: '{"number":"{{telefone}}","text":"{{mensagem}}"}',
    note: 'No Evolution, em Webhook da instância, cole o link que vamos te dar e marque o evento MESSAGES_UPSERT.',
  },
  zapi: {
    label: 'Z-API',
    url: 'https://api.z-api.io/instances/SUA-INSTANCIA/token/SEU-TOKEN/send-text',
    headers: 'Client-Token: SEU-CLIENT-TOKEN',
    body: '{"phone":"{{telefone}}","message":"{{mensagem}}"}',
    note: 'Na Z-API, em Webhooks › “Ao receber”, cole o link que vamos te dar.',
  },
  other: {
    label: 'Outra / meu sistema',
    url: '',
    headers: '',
    body: '{"phone":"{{telefone}}","message":"{{mensagem}}"}',
    note: 'Configure o seu sistema para mandar as mensagens recebidas para o link que vamos te dar (POST com JSON ou formulário).',
  },
}

function useCopy() {
  const [copied, setCopied] = useState('')
  return {
    copied,
    copy: (t: string, k: string) =>
      navigator.clipboard?.writeText(t).then(() => {
        setCopied(k)
        window.setTimeout(() => setCopied(''), 1600)
      }),
  }
}

function CopyBox({ value, k, copy, copied }: { value: string; k: string; copy: (t: string, k: string) => void; copied: string }) {
  return (
    <div className="crm-linkbox">
      <code>{value}</code>
      <button className="glass-btn glass-btn--primary" onClick={() => copy(value, k)}>
        {copied === k ? <Check size={15} /> : <Copy size={15} />} {copied === k ? 'Copiado!' : 'Copiar'}
      </button>
    </div>
  )
}

/** "Enviar mensagem de teste" to a number the person types. */
export function TestMessage({ id }: { id: string }) {
  const [phone, setPhone] = useState('')
  const [st, setSt] = useState<{ s: 'idle' | 'busy' | 'ok' | 'err'; msg?: string }>({ s: 'idle' })
  return (
    <div className="crm-testmsg">
      <Input label="Mandar uma mensagem de teste para (seu celular)" value={formatPhone(phone)} onChange={(v) => setPhone(digits(v).slice(0, 13))} inputMode="tel" placeholder="(11) 98888-7777" />
      <button
        className="glass-btn"
        disabled={digits(phone).length < 10 || st.s === 'busy'}
        onClick={async () => {
          setSt({ s: 'busy' })
          try {
            const d = await integrations.waTest(id, phone, 'Teste do GapCore CRM ✅')
            setSt(d.ok ? { s: 'ok', msg: 'Enviada! Confira no celular.' } : { s: 'err', msg: d.error })
          } catch (err) {
            setSt({ s: 'err', msg: errMessage(err) })
          }
        }}
      >
        {st.s === 'busy' ? <Loader2 size={15} className="crm-spin" /> : <Send size={15} />} Enviar teste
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

/** QR code / connected number, refreshed while visible. */
export function QRConnect({ id, autoStart, onConnected }: { id: string; autoStart?: boolean; onConnected?: (s: WAState) => void }) {
  const [state, setState] = useState<WAState | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    let notified = false
    const tick = async () => {
      try {
        const s = await integrations.waState(id)
        if (!alive) return
        setState(s)
        if (s.state === 'connected' && !notified) {
          notified = true
          onConnected?.(s)
        }
      } catch {
        /* keep last state */
      }
    }
    ;(async () => {
      if (autoStart) {
        try {
          setState(await integrations.waConnect(id))
        } catch {
          /* polling shows the state */
        }
      }
      tick()
    })()
    const t = window.setInterval(tick, 2500)
    return () => {
      alive = false
      window.clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const connect = async () => {
    setBusy(true)
    try {
      setState(await integrations.waConnect(id))
    } finally {
      setBusy(false)
    }
  }

  if (!state)
    return (
      <p className="crm-muted">
        <Loader2 size={14} className="crm-spin" /> Preparando…
      </p>
    )

  if (state.state === 'connected')
    return (
      <div className="crm-wa-ok">
        <CheckCircle2 size={22} />
        <div>
          <b>WhatsApp conectado</b>
          <small>
            {state.account ? `+${state.account}` : ''} {state.name && `· ${state.name}`}
          </small>
        </div>
        <button
          className="glass-btn crm-btn-danger"
          onClick={async () => {
            await integrations.waLogout(id)
            setState({ state: 'disconnected' })
          }}
        >
          <LogOut size={14} /> Desconectar
        </button>
      </div>
    )

  if (state.state === 'qr' && state.qr)
    return (
      <div className="crm-qr">
        <img src={state.qr} alt="QR code para conectar o WhatsApp" />
        <ol className="crm-howto">
          <li>Abra o WhatsApp no celular da empresa.</li>
          <li>
            Toque em <b>⋮ Mais opções</b> (ou <b>Configurações</b> no iPhone) › <b>Aparelhos conectados</b> › <b>Conectar um aparelho</b>.
          </li>
          <li>Aponte a câmera para este código.</li>
        </ol>
        <small className="crm-muted">
          <RefreshCw size={11} /> O código se renova sozinho. Esta tela muda quando conectar.
        </small>
      </div>
    )

  return (
    <div className="crm-wa-off">
      {state.state === 'connecting' ? (
        <p className="crm-muted">
          <Loader2 size={14} className="crm-spin" /> Conectando… o QR code aparece em instantes.
        </p>
      ) : (
        <>
          <p className={state.state === 'error' ? 'crm-lookup is-err' : 'crm-muted'}>{state.message ?? 'O WhatsApp está desconectado.'}</p>
          <button className="glass-btn glass-btn--primary" onClick={connect} disabled={busy}>
            {busy ? <Loader2 size={15} className="crm-spin" /> : <QrCode size={15} />} Conectar (mostrar QR code)
          </button>
        </>
      )}
    </div>
  )
}

/* ── Assistente ─────────────────────────────────────────────────────────── */

type Step = 'choose' | 'setup' | 'done'

export function WhatsAppWizard({ open, hub, boot, onClose, onCreated }: { open: boolean; hub: Hub; boot: Bootstrap; onClose: () => void; onCreated: () => void }) {
  const [step, setStep] = useState<Step>('choose')
  const [provider, setProvider] = useState<Provider>('waha')
  const [name, setName] = useState('WhatsApp')
  const [createDeal, setCreateDeal] = useState(true)
  const [stageId, setStageId] = useState('')
  const [sourceId, setSourceId] = useState('')
  const [meta, setMeta] = useState({ phoneNumberId: '', accessToken: '', appSecret: '' })
  const [preset, setPreset] = useState('evolution')
  const [custom, setCustom] = useState({ sendUrl: PRESETS.evolution.url, sendHeaders: PRESETS.evolution.headers, sendBody: PRESETS.evolution.body })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ field?: string; msg: string } | null>(null)
  const [created, setCreated] = useState<{ integration: Integration; link?: string } | null>(null)
  const [connected, setConnected] = useState(false)
  const { copied, copy } = useCopy()

  useEffect(() => {
    if (!open) return
    setStep('choose')
    setProvider(hub.waha ? 'waha' : 'meta')
    setName('WhatsApp')
    setCreateDeal(true)
    setStageId('')
    setSourceId(boot.sources.find((s) => s.name === 'WhatsApp')?.id ?? '')
    setMeta({ phoneNumberId: '', accessToken: '', appSecret: '' })
    setPreset('evolution')
    setCustom({ sendUrl: PRESETS.evolution.url, sendHeaders: PRESETS.evolution.headers, sendBody: PRESETS.evolution.body })
    setError(null)
    setCreated(null)
    setConnected(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const stages = boot.pipelines[0]?.stages ?? []

  const create = async () => {
    setBusy(true)
    setError(null)
    const base = { provider, createDeal, stageId: stageId || undefined, sourceId: sourceId || undefined }
    const config = provider === 'meta' ? { ...base, ...meta } : provider === 'custom' ? { ...base, ...custom, preset } : base
    try {
      const r = await integrations.create('whatsapp', name, config)
      setCreated(r)
      setStep('done')
      onCreated()
    } catch (err) {
      setError({ field: (err as { field?: string }).field, msg: errMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  const options = (
    <>
      <Input label="Nome desta conexão" value={name} onChange={setName} maxLength={80} hint="Ex.: WhatsApp da loja, Comercial…" />
      <Toggle checked={createDeal} onChange={setCreateDeal} label="Criar uma negociação quando um cliente novo mandar mensagem" />
      {createDeal && (
        <ChipPicker label="Em que etapa ela entra?" value={stageId || stages[0]?.id || ''} allowNone={false} onChange={setStageId} options={stages.map((s) => ({ value: s.id, label: s.name }))} />
      )}
    </>
  )

  const title =
    step === 'choose'
      ? 'Conectar o WhatsApp'
      : step === 'setup'
        ? { waha: 'Rápido, com QR code', meta: 'WhatsApp oficial da Meta', custom: 'Minha própria API' }[provider]
        : provider === 'waha'
          ? connected
            ? 'Pronto! WhatsApp conectado'
            : 'Escaneie o QR code'
          : 'Quase lá: falta um passo'

  return (
    <Modal
      open={open}
      onClose={onClose}
      backdropCloses={false}
      wide
      title={title}
      subtitle={step === 'choose' ? 'As conversas aparecem dentro de cada cliente, e clientes novos entram sozinhos no CRM.' : undefined}
      footer={
        step === 'setup' ? (
          <>
            <button className="glass-btn" onClick={() => setStep('choose')}>
              <ArrowLeft size={15} /> Voltar
            </button>
            <span className="crm-grow" />
            <button className="glass-btn glass-btn--primary" disabled={busy || !name.trim()} onClick={create}>
              {busy ? <Loader2 size={15} className="crm-spin" /> : provider === 'waha' ? <QrCode size={15} /> : <Check size={15} />}
              {provider === 'waha' ? 'Gerar QR code' : 'Salvar e continuar'}
            </button>
          </>
        ) : step === 'done' ? (
          <>
            <span className="crm-grow" />
            <button className="glass-btn glass-btn--primary" onClick={onClose}>
              <Check size={15} /> {provider === 'waha' && !connected ? 'Fazer isso depois' : 'Concluir'}
            </button>
          </>
        ) : null
      }
    >
      {error && !['phoneNumberId', 'sendUrl'].includes(error.field ?? '') && <p className="crm-alert">{error.msg}</p>}

      {step === 'choose' && (
        <div className="crm-wa-choose">
          <button className="crm-wa-opt" onClick={() => (setProvider('meta'), setName('WhatsApp oficial'), setStep('setup'))}>
            <span className="crm-int__icon is-auto">
              <ShieldCheck size={18} />
            </span>
            <b>
              Oficial da Meta <span className="chip chip--brand">Recomendado</span>
            </b>
            <small>
              O caminho aprovado pela Meta (WhatsApp Business API): seu número não corre risco de bloqueio e aguenta volume. Precisa
              de uma conta Meta Business — o passo a passo está na próxima tela.
            </small>
          </button>
          <button className="crm-wa-opt" disabled={!hub.waha} onClick={() => (setProvider('waha'), setName('WhatsApp'), setStep('setup'))}>
            <span className="crm-int__icon">
              <Zap size={18} />
            </span>
            <b>
              Rápido, com QR code <span className="chip">Para testar</span>
            </b>
            <small>Escaneie com o celular e pronto, em 1 minuto. Grátis.</small>
            <small className="crm-wa-opt__warn">
              <AlertTriangle size={11} /> Conexão não oficial: o WhatsApp pode bloquear o número, sem aviso e sem recurso — ainda
              mais com muitas mensagens. Use para testar ou com pouco volume.
            </small>
            {!hub.waha && <small className="crm-wa-opt__warn">Indisponível neste servidor.</small>}
          </button>
          <button className="crm-wa-opt" onClick={() => (setProvider('custom'), setName('WhatsApp'), setStep('setup'))}>
            <span className="crm-int__icon">
              <Code2 size={18} />
            </span>
            <b>Minha própria API</b>
            <small>Já usa Evolution, Z-API, Twilio ou outro sistema? Conecte do seu jeito, com total liberdade.</small>
          </button>
        </div>
      )}

      {step === 'setup' && provider === 'waha' && (
        <div className="crm-form">
          <p className="crm-note">
            <Smartphone size={14} /> Tenha em mãos o celular com o WhatsApp da empresa — no próximo passo você vai escanear um código com ele.
          </p>
          <p className="crm-alert crm-alert--soft crm-alert--warn">
            <AlertTriangle size={14} /> Esta conexão não é oficial. Para o número principal da empresa, prefira a opção “Oficial da Meta”.
          </p>
          {options}
        </div>
      )}

      {step === 'setup' && provider === 'meta' && (
        <div className="crm-form">
          <ol className="crm-howto">
            <li>
              Em <b>business.facebook.com</b>, tenha (ou crie) a conta empresarial da sua empresa.
            </li>
            <li>
              Em <b>developers.facebook.com</b> › <b>Meus apps</b> › <b>Criar app</b> (tipo “Empresa”) e adicione o produto <b>WhatsApp</b>.
            </li>
            <li>
              Em <b>WhatsApp</b> › <b>Configuração da API</b>, adicione o número da empresa e copie o “ID do número de telefone”.
            </li>
            <li>
              Em <b>business.facebook.com</b> › <b>Configurações</b> › <b>Usuários do sistema</b>, crie um usuário, dê acesso ao app e
              gere um token permanente com as permissões <code>whatsapp_business_messaging</code> e{' '}
              <code>whatsapp_business_management</code>.
            </li>
          </ol>
          <p className="crm-hint">Travou em algum passo? Fale com suporte@gapcore.com: fazemos a configuração junto com você.</p>
          <Input label="ID do número de telefone" value={meta.phoneNumberId} onChange={(v) => setMeta({ ...meta, phoneNumberId: v.trim() })} error={error?.field === 'phoneNumberId' ? error.msg : undefined} />
          <Input label="Token de acesso" value={meta.accessToken} onChange={(v) => setMeta({ ...meta, accessToken: v.trim() })} type="password" />
          <Input label="Chave secreta do app (opcional, recomendado)" value={meta.appSecret} onChange={(v) => setMeta({ ...meta, appSecret: v.trim() })} type="password" hint="Com ela conferimos que as mensagens vieram mesmo da Meta." />
          {options}
        </div>
      )}

      {step === 'setup' && provider === 'custom' && (
        <div className="crm-form">
          <ChipPicker
            label="Qual você usa?"
            value={preset}
            allowNone={false}
            onChange={(p) => {
              setPreset(p)
              setCustom({ sendUrl: PRESETS[p].url, sendHeaders: PRESETS[p].headers, sendBody: PRESETS[p].body })
            }}
            options={Object.entries(PRESETS).map(([k, v]) => ({ value: k, label: v.label }))}
          />
          <p className="crm-hint">Para <b>enviar</b> mensagens do CRM, diga como chamar a sua API (troque as partes em MAIÚSCULAS):</p>
          <Input label="Endereço de envio (URL)" value={custom.sendUrl} onChange={(v) => setCustom({ ...custom, sendUrl: v })} inputMode="url" error={error?.field === 'sendUrl' ? error.msg : undefined} />
          <TextArea label="Cabeçalhos (um por linha: Nome: valor)" value={custom.sendHeaders} onChange={(v) => setCustom({ ...custom, sendHeaders: v })} rows={2} />
          <TextArea label="Corpo da mensagem" value={custom.sendBody} onChange={(v) => setCustom({ ...custom, sendBody: v })} rows={3} />
          <p className="crm-hint">
            Use <code>{'{{telefone}}'}</code>, <code>{'{{mensagem}}'}</code> e <code>{'{{nome}}'}</code> — trocamos pelos dados de cada envio. Para <b>receber</b>, no próximo passo damos um link para colar na sua ferramenta.
          </p>
          {options}
        </div>
      )}

      {step === 'done' && created && provider === 'waha' && (
        <div className="crm-form">
          <QRConnect
            id={created.integration.id}
            onConnected={() => {
              setConnected(true)
              onCreated()
            }}
          />
          {connected && <TestMessage id={created.integration.id} />}
        </div>
      )}

      {step === 'done' && created && provider === 'meta' && (
        <div className="crm-form">
          <p className="crm-note">
            Para a Meta mandar as mensagens recebidas para cá: no painel do app › <b>WhatsApp</b> › <b>Configuração</b> › <b>Webhook</b>, clique em “Editar”, cole os dois valores abaixo e assine o campo <b>messages</b>.
          </p>
          <span className="crm-field__label">URL de retorno (callback)</span>
          <CopyBox value={created.link ?? ''} k="link" copy={copy} copied={copied} />
          <span className="crm-field__label">Token de verificação</span>
          <CopyBox value={created.integration.config.verifyToken ?? ''} k="vt" copy={copy} copied={copied} />
          <p className="crm-alert crm-alert--soft crm-alert--warn">
            <AlertTriangle size={14} /> Guarde a URL: por segurança ela só aparece agora. A Meta exige que a plataforma esteja publicada com HTTPS.
          </p>
          <TestMessage id={created.integration.id} />
        </div>
      )}

      {step === 'done' && created && provider === 'custom' && (
        <div className="crm-form">
          <p className="crm-note">{PRESETS[preset].note}</p>
          <span className="crm-field__label">Link para receber as mensagens</span>
          <CopyBox value={created.link ?? ''} k="link" copy={copy} copied={copied} />
          <p className="crm-alert crm-alert--soft crm-alert--warn">
            <AlertTriangle size={14} /> Guarde o link: por segurança ele só aparece agora. Se perder, gere outro na conexão.
          </p>
          <p className="crm-hint">Reconhecemos sozinhos os formatos de Evolution, Z-API, Twilio e similares. Se algo não encaixar, ajuste na conexão depois do primeiro recebimento.</p>
          <TestMessage id={created.integration.id} />
        </div>
      )}
    </Modal>
  )
}

/* ── Painel da conexão ──────────────────────────────────────────────────── */

export function WhatsAppSettings({ i, save }: { i: Integration; save: (c: Partial<Integration['config']>, ok?: string) => void }) {
  const [f, setF] = useState(i.config)
  useEffect(() => setF(i.config), [i.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const field = (k: keyof Integration['config'], label: string, opts: { type?: string; area?: boolean; hint?: string } = {}) => {
    const v = (f[k] as string | undefined) ?? ''
    const commit = () => v !== ((i.config[k] as string | undefined) ?? '') && save({ [k]: v }, 'Salvo')
    return opts.area ? (
      <div onBlur={commit}>
        <TextArea label={label} value={v} onChange={(x) => setF({ ...f, [k]: x })} rows={2} />
      </div>
    ) : (
      <Input label={label} value={v} type={opts.type} hint={opts.hint} onChange={(x) => setF({ ...f, [k]: x })} onBlur={commit} />
    )
  }
  const keys = Object.keys(i.lastSample ?? {})
  return (
    <section className="crm-sec">
      <h4 className="crm-sec__title">Configuração</h4>
      {i.config.provider === 'meta' && (
        <>
          {field('phoneNumberId', 'ID do número de telefone')}
          {field('accessToken', 'Token de acesso', { hint: 'Guardado com segurança. Digite um novo para trocar.' })}
          {field('appSecret', 'Chave secreta do app')}
          <Input label="Token de verificação do webhook" value={i.config.verifyToken ?? ''} onChange={() => {}} />
        </>
      )}
      {i.config.provider === 'custom' && (
        <>
          {field('sendUrl', 'Endereço de envio (URL)')}
          {field('sendHeaders', 'Cabeçalhos', { area: true })}
          {field('sendBody', 'Corpo da mensagem ({{telefone}}, {{mensagem}}, {{nome}})', { area: true })}
          {keys.length > 0 && (
            <>
              <p className="crm-hint">Chegou algo que não reconhecemos. Diga onde estão o telefone e o texto:</p>
              {(['inPhone', 'inText', 'inName'] as const).map((k) => (
                <div className="crm-field" key={k}>
                  <span className="crm-field__label">{{ inPhone: 'Telefone do cliente', inText: 'Texto da mensagem', inName: 'Nome do cliente' }[k]}</span>
                  <div className="crm-field__box">
                    <GlassSelect
                      variant="field"
                      value={i.config[k] ?? ''}
                      onChange={(v) => save({ [k]: v }, 'Salvo — vale para as próximas mensagens')}
                      aria-label={{ inPhone: 'Telefone do cliente', inText: 'Texto da mensagem', inName: 'Nome do cliente' }[k]}
                      options={[{ value: '', label: 'Reconhecer sozinho' }, ...keys.map((key) => ({ value: key, label: key, hint: String(i.lastSample?.[key]).slice(0, 40) }))]}
                    />
                  </div>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </section>
  )
}
