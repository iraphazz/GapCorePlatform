import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Check, GitBranch, Hourglass, ListPlus, Loader2, Pencil, Plus, ShieldCheck, Sparkles, Tag, ThumbsDown, Trash2, X } from 'lucide-react'
import { useSession } from '@/core/auth'
import { useShell } from '@/core/shell'
import { Toggle } from '@/shell/login/controls'
import { GlassSelect } from '@/ui/GlassSelect'
import { Segmented } from '@/ui/Segmented'
import { ai as aiApi, companySettings, crm, type AISettings, type Bootstrap, type CompanySettings, type CustomField, type FieldType, type Pipeline, type Ref } from './api'
import { AutomationsSettings } from './Automations'
import { CompanyProfileSettings } from './CompanyProfile'
import { GoalsSettings } from './Goals'
import { ProductCatalog } from './Products'
import { errMessage, Input, Modal, Select } from './ui'

type Sec = 'pipelines' | 'sources' | 'loss' | 'products' | 'fields' | 'inbox' | 'automations' | 'ai' | 'company' | 'goals'

const move = <T,>(list: T[], i: number, d: -1 | 1) => {
  const j = i + d
  if (j < 0 || j >= list.length) return list
  const n = [...list]
  ;[n[i], n[j]] = [n[j], n[i]]
  return n
}

/** Inline editable name: click the pencil, type, Enter saves, Esc cancels. */
function EditableName({ value, onSave, placeholder }: { value: string; onSave: (v: string) => Promise<void>; placeholder?: string }) {
  const [editing, setEditing] = useState(false)
  const [v, setV] = useState(value)
  const [busy, setBusy] = useState(false)
  if (!editing)
    return (
      <span className="crm-set__name">
        <b>{value}</b>
        <button className="crm-set__pen" onClick={() => (setV(value), setEditing(true))} aria-label={`Renomear ${value}`}>
          <Pencil size={12} />
        </button>
      </span>
    )
  const save = async () => {
    if (!v.trim() || v.trim() === value) return setEditing(false)
    setBusy(true)
    try {
      await onSave(v.trim())
      setEditing(false)
    } finally {
      setBusy(false)
    }
  }
  return (
    <span className="crm-set__name crm-set__name--edit">
      <input
        autoFocus
        value={v}
        placeholder={placeholder}
        onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save()
          if (e.key === 'Escape') setEditing(false)
        }}
      />
      <button className="glass-btn glass-btn--icon" onClick={save} disabled={busy} aria-label="Salvar">
        {busy ? <Loader2 size={13} className="crm-spin" /> : <Check size={13} />}
      </button>
      <button className="glass-btn glass-btn--icon" onClick={() => setEditing(false)} aria-label="Cancelar">
        <X size={13} />
      </button>
    </span>
  )
}

function AddRow({ placeholder, onAdd }: { placeholder: string; onAdd: (name: string) => Promise<void> }) {
  const [v, setV] = useState('')
  const [busy, setBusy] = useState(false)
  const add = async () => {
    if (!v.trim()) return
    setBusy(true)
    try {
      await onAdd(v.trim())
      setV('')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="crm-set__add">
      <input value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
      <button className="glass-btn glass-btn--primary" onClick={add} disabled={busy || !v.trim()}>
        {busy ? <Loader2 size={14} className="crm-spin" /> : <Plus size={14} />} Adicionar
      </button>
    </div>
  )
}

/** Configurações do CRM, for admins and managers. */
export function SettingsView({ boot, onChanged }: { boot: Bootstrap; onChanged: () => Promise<void> | void }) {
  const [sec, setSec] = useState<Sec>('pipelines')
  return (
    <div className="crm-set">
      <div className="crm-toolbar crm-set__nav" data-tour="settings-nav">
        <Segmented
          value={sec}
          onChange={setSec}
          options={[
            { value: 'pipelines', label: 'Funis e etapas' },
            { value: 'sources', label: 'Fontes' },
            { value: 'loss', label: 'Motivos de perda' },
            { value: 'products', label: 'Produtos' },
            { value: 'fields', label: 'Campos personalizados' },
            { value: 'inbox', label: 'Conversas' },
            { value: 'goals', label: 'Metas' },
            { value: 'automations', label: 'Automações' },
            { value: 'company', label: 'Empresa' },
            ...(boot.aiAvailable ? [{ value: 'ai' as Sec, label: 'IA' }] : []),
          ]}
        />
      </div>
      {sec === 'pipelines' && <Pipelines boot={boot} onChanged={onChanged} />}
      {sec === 'sources' && (
        <RefList
          list="sources"
          icon={Tag}
          items={boot.sources}
          text="De onde vêm seus clientes. Saber a fonte mostra onde vale investir."
          placeholder="Ex.: TikTok, Feira, Parceiro"
          onChanged={onChanged}
        />
      )}
      {sec === 'loss' && (
        <RefList
          list="loss-reasons"
          icon={ThumbsDown}
          items={boot.lossReasons}
          text="As opções que aparecem ao marcar uma perda. Os relatórios mostram os motivos mais comuns."
          placeholder="Ex.: Prazo de entrega"
          onChanged={onChanged}
        />
      )}
      {sec === 'products' && <ProductCatalog />}
      {sec === 'fields' && <Fields boot={boot} onChanged={onChanged} />}
      {sec === 'inbox' && <InboxSettings />}
      {sec === 'automations' && <AutomationsSettings boot={boot} />}
      {sec === 'company' && <CompanyProfileSettings />}
      {sec === 'goals' && <GoalsSettings />}
      {sec === 'ai' && boot.aiAvailable && <AISettingsBox onChanged={onChanged} />}
    </div>
  )
}

function Pipelines({ boot, onChanged }: { boot: Bootstrap; onChanged: () => Promise<void> | void }) {
  const { toast } = useShell()
  const [removing, setRemoving] = useState<{ pipeline: Pipeline; stageId: string } | null>(null)
  const [moveTo, setMoveTo] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      await onChanged()
    } catch (err) {
      toast(errMessage(err))
    }
  }

  return (
    <div className="crm-set__grid">
      {boot.pipelines.map((p, pi) => (
        <div key={p.id} className="crm-set__box">
          <div className="crm-set__head">
            <GitBranch size={15} />
            <EditableName value={p.name} onSave={(n) => run(() => crm.renamePipeline(p.id, n))} />
            <span className="crm-grow" />
            <button className="glass-btn glass-btn--icon" aria-label="Subir funil" disabled={pi === 0} onClick={() => run(() => crm.reorder('pipelines', move(boot.pipelines, pi, -1).map((x) => x.id)))}>
              <ArrowUp size={13} />
            </button>
            <button
              className="glass-btn glass-btn--icon"
              aria-label="Descer funil"
              disabled={pi === boot.pipelines.length - 1}
              onClick={() => run(() => crm.reorder('pipelines', move(boot.pipelines, pi, 1).map((x) => x.id)))}
            >
              <ArrowDown size={13} />
            </button>
            {boot.pipelines.length > 1 && (
              <button
                className="glass-btn glass-btn--icon"
                aria-label={`Excluir funil ${p.name}`}
                onClick={() => run(() => crm.deletePipeline(p.id).then(() => toast(`Funil “${p.name}” excluído`, { icon: Trash2 })))}
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
          <ol className="crm-set__stages">
            {p.stages.map((s, si) => (
              <li key={s.id} className="crm-set__item">
                <span className="crm-col__step">{si + 1}</span>
                <EditableName value={s.name} onSave={(n) => run(() => crm.renameStage(s.id, n))} />
                <button className="glass-btn glass-btn--icon" aria-label="Subir etapa" disabled={si === 0} onClick={() => run(() => crm.reorder('stages', move(p.stages, si, -1).map((x) => x.id), p.id))}>
                  <ArrowUp size={13} />
                </button>
                <button
                  className="glass-btn glass-btn--icon"
                  aria-label="Descer etapa"
                  disabled={si === p.stages.length - 1}
                  onClick={() => run(() => crm.reorder('stages', move(p.stages, si, 1).map((x) => x.id), p.id))}
                >
                  <ArrowDown size={13} />
                </button>
                {p.stages.length > 1 && (
                  <button
                    className="glass-btn glass-btn--icon"
                    aria-label={`Excluir etapa ${s.name}`}
                    onClick={() => {
                      setMoveTo(p.stages.find((x) => x.id !== s.id)!.id)
                      setRemoving({ pipeline: p, stageId: s.id })
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </li>
            ))}
          </ol>
          <AddRow placeholder="Nova etapa" onAdd={(n) => run(() => crm.createStage(p.id, n))} />
        </div>
      ))}
      <div className="crm-set__box crm-set__box--new">
        <h4>Novo funil</h4>
        <p className="crm-muted">Um funil para cada processo: vendas, pós-venda, parcerias… Já vem com etapas que você pode mudar.</p>
        <AddRow placeholder="Nome do funil" onAdd={(n) => run(() => crm.createPipeline(n, []).then(() => toast(`Funil “${n}” criado`, { tone: 'success' })))} />
      </div>

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Excluir etapa"
        subtitle="As negociações desta etapa vão para outra etapa do mesmo funil."
        footer={
          <>
            <button className="glass-btn" onClick={() => setRemoving(null)}>
              Cancelar
            </button>
            <button
              className="glass-btn crm-btn-danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await run(() => crm.deleteStage(removing!.stageId, moveTo))
                  setRemoving(null)
                } catch {
                  /* toast shown */
                } finally {
                  setBusy(false)
                }
              }}
            >
              <Trash2 size={14} /> Excluir etapa
            </button>
          </>
        }
      >
        {removing && (
          <Select
            label="Mover as negociações para"
            value={moveTo}
            empty={null}
            onChange={setMoveTo}
            options={removing.pipeline.stages.filter((s) => s.id !== removing.stageId).map((s) => ({ value: s.id, label: s.name }))}
          />
        )}
      </Modal>
    </div>
  )
}

function RefList({
  list,
  icon: Icon,
  items,
  text,
  placeholder,
  onChanged,
}: {
  list: 'sources' | 'loss-reasons'
  icon: typeof Tag
  items: Ref[]
  text: string
  placeholder: string
  onChanged: () => Promise<void> | void
}) {
  const { toast } = useShell()
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      await onChanged()
    } catch (err) {
      toast(errMessage(err))
    }
  }
  return (
    <div className="crm-set__box">
      <p className="crm-muted">{text}</p>
      {items.map((r, i) => (
        <div key={r.id} className="crm-set__item">
          <Icon size={14} />
          <EditableName value={r.name} onSave={(n) => run(() => crm.renameListItem(list, r.id, n))} />
          <button className="glass-btn glass-btn--icon" aria-label="Subir" disabled={i === 0} onClick={() => run(() => crm.reorder(list, move(items, i, -1).map((x) => x.id)))}>
            <ArrowUp size={13} />
          </button>
          <button className="glass-btn glass-btn--icon" aria-label="Descer" disabled={i === items.length - 1} onClick={() => run(() => crm.reorder(list, move(items, i, 1).map((x) => x.id)))}>
            <ArrowDown size={13} />
          </button>
          <button className="glass-btn glass-btn--icon" aria-label={`Remover ${r.name}`} onClick={() => run(() => crm.archiveListItem(list, r.id))}>
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <AddRow placeholder={placeholder} onAdd={(n) => run(() => crm.addListItem(list, n))} />
    </div>
  )
}

const TYPE_LABEL: Record<FieldType, string> = {
  text: 'Texto curto',
  long_text: 'Texto longo',
  number: 'Número',
  money: 'Valor (R$)',
  date: 'Data',
  select: 'Lista de opções',
  boolean: 'Sim / Não',
}
const ENTITY_LABEL: Record<CustomField['entity'], string> = { deal: 'Negociações', contact: 'Contatos', organization: 'Empresas' }

function Fields({ boot, onChanged }: { boot: Bootstrap; onChanged: () => Promise<void> | void }) {
  const { toast } = useShell()
  const [entity, setEntity] = useState<CustomField['entity']>('deal')
  const [label, setLabel] = useState('')
  const [type, setType] = useState<FieldType>('text')
  const [options, setOptions] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState<CustomField | null>(null)
  const [editOpts, setEditOpts] = useState('')
  const list = boot.fields.filter((f) => f.entity === entity)
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
      await onChanged()
    } catch (err) {
      toast(errMessage(err))
    }
  }
  const create = async () => {
    setBusy(true)
    try {
      await run(() =>
        crm.createField({
          entity,
          label,
          type,
          options: options
            .split(/\n|;/)
            .map((x) => x.trim())
            .filter(Boolean),
        }),
      )
      setLabel('')
      setOptions('')
    } catch {
      /* toast shown */
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="crm-set__grid">
      <div className="crm-set__box">
        <div className="crm-set__head">
          <Segmented
            value={entity}
            onChange={setEntity}
            options={(['deal', 'contact', 'organization'] as const).map((e) => ({ value: e, label: ENTITY_LABEL[e] }))}
          />
        </div>
        {list.length === 0 && <p className="crm-hint">Nenhum campo extra em {ENTITY_LABEL[entity].toLowerCase()}. Crie ao lado o que sua empresa precisa anotar.</p>}
        {list.map((f, i) => (
          <div key={f.id} className="crm-set__item">
            <ListPlus size={14} />
            <span className="crm-set__name">
              <EditableName value={f.label} onSave={(n) => run(() => crm.updateField(f.id, { label: n }))} />
              <small>
                {TYPE_LABEL[f.type]}
                {f.type === 'select' && `: ${f.options.join(', ')}`}
              </small>
            </span>
            {f.type === 'select' && (
              <button className="glass-btn glass-btn--icon" aria-label="Editar opções" onClick={() => (setEditing(f), setEditOpts(f.options.join('\n')))}>
                <Pencil size={13} />
              </button>
            )}
            <button className="glass-btn glass-btn--icon" aria-label="Subir" disabled={i === 0} onClick={() => run(() => crm.reorder('fields', move(list, i, -1).map((x) => x.id)))}>
              <ArrowUp size={13} />
            </button>
            <button className="glass-btn glass-btn--icon" aria-label="Descer" disabled={i === list.length - 1} onClick={() => run(() => crm.reorder('fields', move(list, i, 1).map((x) => x.id)))}>
              <ArrowDown size={13} />
            </button>
            <button className="glass-btn glass-btn--icon" aria-label={`Remover ${f.label}`} onClick={() => run(() => crm.deleteField(f.id))}>
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
      <div className="crm-set__box crm-set__box--new">
        <h4>Novo campo em {ENTITY_LABEL[entity].toLowerCase()}</h4>
        <div className="crm-form">
          <Input label="Nome do campo" value={label} onChange={setLabel} placeholder="Ex.: Data de aniversário, Tipo de contrato" />
          <Select label="Tipo" value={type} empty={null} onChange={(v) => setType(v as FieldType)} options={Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
          {type === 'select' && (
            <div className="crm-field">
              <label>Opções (uma por linha)</label>
              <div className="crm-field__box crm-field__box--area">
                <textarea rows={4} value={options} onChange={(e) => setOptions(e.target.value)} placeholder={'Mensal\nAnual'} />
              </div>
            </div>
          )}
          <button className="glass-btn glass-btn--primary" onClick={create} disabled={busy || !label.trim()}>
            {busy ? <Loader2 size={14} className="crm-spin" /> : <Plus size={14} />} Criar campo
          </button>
        </div>
      </div>
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={`Opções de “${editing?.label ?? ''}”`}
        footer={
          <button
            className="glass-btn glass-btn--primary"
            onClick={() =>
              run(() =>
                crm.updateField(editing!.id, {
                  options: editOpts
                    .split('\n')
                    .map((x) => x.trim())
                    .filter(Boolean),
                }),
              ).then(() => setEditing(null))
            }
          >
            <Check size={14} /> Salvar
          </button>
        }
      >
        <div className="crm-field">
          <label>Uma opção por linha</label>
          <div className="crm-field__box crm-field__box--area">
            <textarea rows={6} value={editOpts} onChange={(e) => setEditOpts(e.target.value)} />
          </div>
        </div>
      </Modal>
    </div>
  )
}

const REPLY_ALERT = [0, 10, 15, 30, 45, 60, 120, 240, 1440]
const minutesLabel = (m: number) => (m === 0 ? 'Não avisar' : m < 60 ? `${m} minutos` : m === 60 ? '1 hora' : m === 1440 ? '24 horas' : `${m / 60} horas`)

/** Conversas: when a client waiting for an answer rings the bell. */
function InboxSettings() {
  const { toast } = useShell()
  const [cs, setCs] = useState<CompanySettings | null>(null)
  useEffect(() => {
    companySettings
      .get()
      .then(setCs)
      .catch((err) => toast(errMessage(err)))
  }, [toast])
  const save = async (c: Partial<CompanySettings>) => {
    try {
      setCs(await companySettings.update(c))
      toast('Salvo', { tone: 'success' })
    } catch (err) {
      toast(errMessage(err))
    }
  }
  const options = REPLY_ALERT.includes(cs?.replyAlertMinutes ?? 30) ? REPLY_ALERT : [...REPLY_ALERT, cs!.replyAlertMinutes].sort((a, b) => a - b)
  return (
    <div className="crm-set__grid">
      <div className="crm-set__box">
        <div className="crm-set__head">
          <Hourglass size={15} />
          <b>Cliente esperando resposta</b>
        </div>
        <p className="crm-muted">
          Quando um cliente manda mensagem e ninguém responde, o sino avisa o responsável pela conversa (ou os gestores, se ela não tiver responsável). O aviso chega uma vez a cada espera.
        </p>
        {!cs ? (
          <Loader2 size={16} className="crm-spin" />
        ) : (
          <label className="crm-set__inline">
            <span>Avisar depois de</span>
            <GlassSelect
              value={String(cs.replyAlertMinutes)}
              onChange={(v) => save({ replyAlertMinutes: Number(v) })}
              aria-label="Avisar depois de quanto tempo sem resposta"
              options={options.map((m) => ({ value: String(m), label: minutesLabel(m) }))}
            />
          </label>
        )}
      </div>
    </div>
  )
}

const AI_LIMITS = [50, 100, 300, 1000, 3000, 10000]

/** IA: the company's switch (admins accept the notice), monthly limit and use. */
function AISettingsBox({ onChanged }: { onChanged: () => Promise<void> | void }) {
  const { toast } = useShell()
  const session = useSession()
  const isAdmin = session?.role === 'admin'
  const [a, setA] = useState<AISettings | null>(null)
  const [confirming, setConfirming] = useState(false)
  useEffect(() => {
    aiApi
      .settings()
      .then(setA)
      .catch((err) => toast(errMessage(err)))
  }, [toast])
  const save = async (c: { enabled?: boolean; monthlyLimit?: number }, ok: string) => {
    try {
      setA(await aiApi.update(c))
      toast(ok, { tone: 'success' })
      if (c.enabled !== undefined) await onChanged()
    } catch (err) {
      toast(errMessage(err))
    }
  }
  if (!a) return <Loader2 size={16} className="crm-spin" />
  const limits = AI_LIMITS.includes(a.monthlyLimit) ? AI_LIMITS : [...AI_LIMITS, a.monthlyLimit].sort((x, y) => x - y)
  return (
    <div className="crm-set__grid">
      <div className="crm-set__box">
        <div className="crm-set__head">
          <Sparkles size={15} />
          <b>Assistente de IA</b>
          <span className="crm-grow" />
          <Toggle
            checked={a.enabled}
            label={a.enabled ? 'Ligado' : 'Desligado'}
            onChange={(v) => {
              if (!isAdmin) return toast('Só um administrador pode ligar ou desligar a IA.')
              if (v) setConfirming(true)
              else save({ enabled: false }, 'Assistente de IA desligado')
            }}
          />
        </div>
        <p className="crm-muted">
          Dentro de cada conversa, a IA resume o que foi dito, sugere respostas (o vendedor revisa e decide se manda) e sugere
          atualizações para a negociação: etapa, valor, produtos, próxima tarefa e dados do contato. Nada muda sem um clique.
        </p>
        {a.enabled && a.acceptedBy && (
          <p className="crm-set__inline">
            <ShieldCheck size={14} /> Ligado por {a.acceptedBy}
            {a.acceptedAt && ` em ${new Date(a.acceptedAt).toLocaleDateString('pt-BR')}`}
          </p>
        )}
        {confirming && (
          <div className="crm-ai-consent">
            <b>Antes de ligar</b>
            <p>
              Para gerar as sugestões, as últimas mensagens da conversa (sem senhas e códigos) são enviadas ao provedor de IA
              (Anthropic, nos Estados Unidos), que não usa esses dados para treinar modelos. Isso está descrito na Política de
              privacidade. Avise sua equipe e, se preciso, seus clientes.
            </p>
            <span className="crm-set__inline">
              <button
                className="glass-btn glass-btn--primary"
                onClick={() => {
                  setConfirming(false)
                  save({ enabled: true }, 'Assistente de IA ligado')
                }}
              >
                <Check size={14} /> Aceito e quero ligar
              </button>
              <button className="glass-btn" onClick={() => setConfirming(false)}>
                Agora não
              </button>
            </span>
          </div>
        )}
      </div>
      <div className="crm-set__box">
        <div className="crm-set__head">
          <b>Limite por mês</b>
        </div>
        <p className="crm-muted">Cada resumo, sugestão de resposta ou atualização conta como um uso. O contador volta a zero todo dia 1º.</p>
        <label className="crm-set__inline">
          <span>Até</span>
          <GlassSelect
            value={String(a.monthlyLimit)}
            onChange={(v) => save({ monthlyLimit: Number(v) }, 'Limite salvo')}
            aria-label="Limite de usos de IA por mês"
            options={limits.map((n) => ({ value: String(n), label: `${n.toLocaleString('pt-BR')} usos` }))}
          />
        </label>
        <div className="crm-ai-usage" aria-label={`${a.usedThisMonth} de ${a.monthlyLimit} usos neste mês`}>
          <span style={{ width: `${Math.min(100, (a.usedThisMonth / a.monthlyLimit) * 100)}%` }} />
        </div>
        <small className="crm-muted">
          {a.usedThisMonth.toLocaleString('pt-BR')} de {a.monthlyLimit.toLocaleString('pt-BR')} usos neste mês
        </small>
      </div>
    </div>
  )
}
