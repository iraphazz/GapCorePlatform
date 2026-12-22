import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { CircleHelp, Download, Filter, Plus, RotateCcw, Search, ThumbsDown, Trash2, Trophy, X } from 'lucide-react'
import { navigate, useRouteParam } from '@/core/router'
import { useShell } from '@/core/shell'
import { Segmented } from '@/ui/Segmented'
import { GlassSelect } from '@/ui/GlassSelect'
import { brlShort, crm, inbox, type Bootstrap, type Contact, type Deal, type DealQuery, type InboxCounts, type Status } from './api'
import { Board, Card } from './Board'
import { DealPanel, LoseDialog } from './DealPanel'
import { InboxView } from './Inbox'
import { IntegrationsView } from './Integrations'
import { PeopleList } from './People'
import { QuickCreate } from './QuickCreate'
import { ReportsView } from './Reports'
import { SettingsView } from './Settings'
import { TasksView } from './Tasks'
import { TrashDialog } from './Trash'
import { BOARD_TOUR, INBOX_TOUR, INTEGRATIONS_TOUR, PEOPLE_TOUR, REPORTS_TOUR, SETTINGS_TOUR, TASKS_TOUR, Tour, useTour, type TourStep } from './Tour'
import { errMessage, useDebounced } from './ui'
import './crm.css'
import './crm-ext.css'

type Tab = 'deals' | 'inbox' | 'tasks' | 'contacts' | 'organizations' | 'reports' | 'settings' | 'integrations'
const TITLE: Record<Tab, string> = {
  deals: 'Negociações',
  inbox: 'Conversas',
  tasks: 'Tarefas',
  contacts: 'Contatos',
  organizations: 'Empresas',
  reports: 'Relatórios',
  settings: 'Configurações',
  integrations: 'Integrações',
}

const DEAL_LINK = 'negociacao-'
const CONVERSATION_LINK = 'conversas-'

const rise = (i: number) => ({
  initial: { opacity: 0, y: 20, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } },
  transition: { type: 'spring' as const, stiffness: 120, damping: 20, delay: 0.05 + i * 0.06 },
})

export default function CrmView() {
  const { toast } = useShell()
  const param = useRouteParam()
  const [boot, setBoot] = useState<Bootstrap | null>(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<Tab>('deals')
  const [pipelineId, setPipelineId] = useState('')
  const [status, setStatus] = useState<Status>('open')
  const [q, setQ] = useState('')
  const dq = useDebounced(q, 250)
  const [deals, setDeals] = useState<Deal[] | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [create, setCreate] = useState<{ stageId?: string; contact?: Contact } | null>(null)
  const [filters, setFilters] = useState<Pick<DealQuery, 'ownerId' | 'sourceId' | 'minRating' | 'attention'>>({})
  const [showFilters, setShowFilters] = useState(false)
  const [trashOpen, setTrashOpen] = useState(false)
  const [overdue, setOverdue] = useState(0)
  const [inboxCounts, setInboxCounts] = useState<InboxCounts | null>(null)
  const [inboxContact, setInboxContact] = useState<{ id: string } | undefined>()
  const activeFilters = Object.values(filters).filter(Boolean).length
  const [losing, setLosing] = useState<Deal | null>(null)
  // Has this company ever had a negotiation? (the welcome card is for first-timers only)
  const [everHad, setEverHad] = useState(true)

  const reloadBoot = useCallback(
    () =>
      crm
        .bootstrap()
        .then((b) => {
          setBoot(b)
          setPipelineId((p) => (b.pipelines.some((x) => x.id === p) ? p : b.pipelines[0]?.id || ''))
        })
        .catch((err) => setError(errMessage(err))),
    [],
  )
  useEffect(() => {
    reloadBoot()
    // Someone connected or disconnected their Google Agenda somewhere in the CRM.
    window.addEventListener('crm:boot', reloadBoot)
    return () => window.removeEventListener('crm:boot', reloadBoot)
  }, [reloadBoot])

  const refreshOverdue = useCallback(() => {
    crm
      .taskSummary()
      .then((s) => setOverdue(s.overdue))
      .catch(() => {})
  }, [])
  useEffect(() => {
    refreshOverdue()
    const t = window.setInterval(refreshOverdue, 60_000)
    return () => window.clearInterval(t)
  }, [refreshOverdue])

  // A conversation opened from the bell stays open only while on the tab.
  useEffect(() => {
    if (tab !== 'inbox') setInboxContact(undefined)
  }, [tab])

  // The "Conversas" tab shows how many conversations wait to be read.
  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && inbox.summary().then(setInboxCounts).catch(() => {})
    again()
    const t = window.setInterval(again, 30_000)
    return () => window.clearInterval(t)
  }, [])

  // "#/crm/nova" (palette command "Nova negociação") opens the quick create.
  useEffect(() => {
    if (param === 'nova' && boot) {
      setTab('deals')
      setCreate({})
      navigate('crm')
    } else if (param.startsWith(CONVERSATION_LINK) && boot) {
      // "#/crm/conversas-<contactId>": the bell opens a conversation.
      setTab('inbox')
      setInboxContact({ id: param.slice(CONVERSATION_LINK.length) })
      navigate('crm')
    } else if (param.startsWith(DEAL_LINK) && boot) {
      // "#/crm/negociacao-<id>": a link to one negotiation (GapCore World).
      setTab('deals')
      setOpenId(param.slice(DEAL_LINK.length))
      navigate('crm')
    } else if (param && boot && param in TITLE) {
      setTab(param as Tab)
      navigate('crm')
    }
  }, [param, boot])

  const load = useCallback(() => {
    if (!pipelineId) return
    crm
      .deals({ pipelineId, status, q: dq, ...filters })
      .then(setDeals)
      .catch((err) => setError(errMessage(err)))
    refreshOverdue()
  }, [pipelineId, status, dq, filters, refreshOverdue])
  useEffect(load, [load])
  // Coming back to the board (from Tarefas, Contatos…) shows what changed there.
  useEffect(() => {
    if (tab === 'deals') load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])
  // Leads from integrations and colleagues' changes show up when people come
  // back to the tab (no reload needed).
  useEffect(() => {
    const again = () => document.visibilityState === 'visible' && load()
    window.addEventListener('focus', again)
    document.addEventListener('visibilitychange', again)
    return () => {
      window.removeEventListener('focus', again)
      document.removeEventListener('visibilitychange', again)
    }
  }, [load])

  useEffect(() => {
    if (!pipelineId || deals?.length !== 0 || status !== 'open' || dq || activeFilters) return
    crm
      .deals({ pipelineId, limit: '1' })
      .then((all) => setEverHad(all.length > 0))
      .catch(() => {})
  }, [pipelineId, deals, status, dq, activeFilters])

  const boardTour = useTour('crm.board', !!boot && tab === 'deals')
  const inboxTour = useTour('crm.inbox', !!boot && tab === 'inbox')
  const peopleTour = useTour('crm.people', !!boot && (tab === 'contacts' || tab === 'organizations'))
  const intTour = useTour('crm.integrations', !!boot && tab === 'integrations')
  const tasksTour = useTour('crm.tasks', !!boot && tab === 'tasks')
  const reportsTour = useTour('crm.reports', !!boot && tab === 'reports')
  const settingsTour = useTour('crm.settings', !!boot && tab === 'settings')
  const tours: Record<Tab, { t: ReturnType<typeof useTour>; steps: TourStep[] }> = {
    deals: { t: boardTour, steps: BOARD_TOUR },
    inbox: { t: inboxTour, steps: INBOX_TOUR },
    tasks: { t: tasksTour, steps: TASKS_TOUR },
    contacts: { t: peopleTour, steps: PEOPLE_TOUR },
    organizations: { t: peopleTour, steps: PEOPLE_TOUR },
    reports: { t: reportsTour, steps: REPORTS_TOUR },
    settings: { t: settingsTour, steps: SETTINGS_TOUR },
    integrations: { t: intTour, steps: INTEGRATIONS_TOUR },
  }
  const tour = tours[tab].t

  const pipeline = boot?.pipelines.find((p) => p.id === pipelineId) ?? boot?.pipelines[0]
  const total = useMemo(() => (deals ?? []).reduce((n, d) => n + d.valueCents, 0), [deals])

  /* ── Ações ───────────────────────────────────────────────────────────── */

  const replace = (d: Deal) =>
    setDeals((list) => {
      if (!list) return list
      const keep = d.status === status && d.pipelineId === pipelineId
      const rest = list.filter((x) => x.id !== d.id)
      return keep ? [...rest, d] : rest
    })

  const fail = (err: unknown) => {
    toast(errMessage(err))
    load()
  }

  const move = (d: Deal, stageId: string, position: number) => {
    setDeals((list) => list?.map((x) => (x.id === d.id ? { ...x, stageId, position, stageChangedAt: stageId !== d.stageId ? new Date().toISOString() : x.stageChangedAt } : x)) ?? null)
    crm.updateDeal(d.id, { stageId, position }).then(replace).catch(fail)
  }

  const reopen = (d: Deal) => crm.reopen(d.id).then(replace).catch(fail)

  const win = (d: Deal) => {
    setDeals((list) => list?.filter((x) => x.id !== d.id) ?? null)
    crm
      .win(d.id)
      .then((w) => {
        replace(w)
        toast(`Venda marcada! ${w.valueCents ? brlShort(w.valueCents) : ''} 🎉`, { icon: Trophy, tone: 'success', action: { label: 'Desfazer', run: () => reopen(w) } })
      })
      .catch(fail)
  }

  const lose = async (d: Deal, reason: string, note: string) => {
    const l = await crm.lose(d.id, reason, note)
    replace(l)
    toast('Negociação marcada como perdida', { icon: ThumbsDown, action: { label: 'Desfazer', run: () => reopen(l) } })
  }

  const remove = (d: Deal) => {
    setOpenId(null)
    setDeals((list) => list?.filter((x) => x.id !== d.id) ?? null)
    crm
      .trash('deals', d.id)
      .then(() =>
        toast(`“${d.title}” foi para a lixeira`, {
          icon: Trash2,
          action: { label: 'Desfazer', run: () => crm.restore('deals', d.id).then(load).catch(fail) },
        }),
      )
      .catch(fail)
  }

  const created = (d: Deal) => {
    setEverHad(true)
    if (d.pipelineId === pipelineId && status === 'open') setDeals((list) => [...(list ?? []), d])
    toast('Negociação criada!', {
      tone: 'success',
      action: {
        label: 'Desfazer',
        run: () => {
          setDeals((list) => list?.filter((x) => x.id !== d.id) ?? null)
          crm.trash('deals', d.id).catch(fail)
        },
      },
    })
  }

  /* ── Tela ────────────────────────────────────────────────────────────── */

  if (error && !boot) {
    return (
      <div className="crm">
        <p className="crm-alert">{error}</p>
      </div>
    )
  }

  const noDealsYet = tab === 'deals' && status === 'open' && !dq && !activeFilters && deals?.length === 0 && !everHad
  const sub: Record<Tab, string> = {
    deals: '',
    inbox: inboxCounts?.waiting
      ? `${inboxCounts.waiting} ${inboxCounts.waiting === 1 ? 'cliente esperando resposta' : 'clientes esperando resposta'}`
      : 'Todas as conversas do WhatsApp num lugar só',
    tasks: overdue ? `${overdue} ${overdue === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}` : 'Seus próximos passos com cada cliente',
    contacts: 'As pessoas com quem você negocia',
    organizations: 'As empresas dos seus clientes',
    reports: 'Como estão as vendas',
    settings: 'Funis, produtos, automações, dados da empresa e mais',
    integrations: 'Dados entrando e saindo sozinhos',
  }

  return (
    <div className="crm">
      <header className="home__hero crm-hero">
        <motion.div {...rise(0)}>
          <p className="home__date">CRM</p>
          <h1 className="home__title">{TITLE[tab]}</h1>
          <p className="crm-hero__sum">
            {tab === 'deals'
              ? deals
                ? `${deals.length} ${status === 'open' ? 'em andamento' : deals.length === 1 ? (status === 'won' ? 'vendida' : 'perdida') : status === 'won' ? 'vendidas' : 'perdidas'}${total ? ` · ${brlShort(total)}` : ''}`
                : 'Carregando…'
              : sub[tab]}
          </p>
        </motion.div>
        <motion.div className="crm-hero__controls" {...rise(1)}>
          <div className="crm-hero__nav">
            <div data-tour="tabs" className="crm-tabs">
              <Segmented
                label="Seções do CRM"
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'deals', label: 'Negociações' },
                  { value: 'inbox', label: inboxCounts?.unread ? `Conversas · ${inboxCounts.unread}` : 'Conversas' },
                  { value: 'tasks', label: overdue ? `Tarefas · ${overdue}` : 'Tarefas' },
                  { value: 'contacts', label: 'Contatos' },
                  { value: 'organizations', label: 'Empresas' },
                  { value: 'reports', label: 'Relatórios' },
                  ...(boot?.seesAll
                    ? [
                        { value: 'integrations' as Tab, label: 'Integrações' },
                        { value: 'settings' as Tab, label: 'Configurações' },
                      ]
                    : []),
                ]}
              />
            </div>
            <button className="glass-btn glass-btn--icon" onClick={tour.replay} aria-label="Mostrar o tutorial desta tela" title="Mostrar o tutorial desta tela" data-tour="help">
              <CircleHelp size={17} />
            </button>
          </div>
          <div className="crm-hero__action">
            {tab === 'deals' && (
              <button className="glass-btn glass-btn--primary crm-new" onClick={() => setCreate({})} data-tour="new" disabled={!boot}>
                <Plus size={16} /> Nova negociação
              </button>
            )}
          </div>
        </motion.div>
      </header>

      {boot && tab === 'deals' && pipeline && (
        <motion.div {...rise(2)}>
          <div className="crm-toolbar">
            <label className="crm-search">
              <Search size={15} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar negociação, cliente ou telefone" aria-label="Buscar negociações" />
              {q && (
                <button onClick={() => setQ('')} aria-label="Limpar busca">
                  <X size={14} />
                </button>
              )}
            </label>
            {boot.pipelines.length > 1 && (
              <GlassSelect value={pipelineId} onChange={setPipelineId} aria-label="Funil" options={boot.pipelines.map((p) => ({ value: p.id, label: p.name }))} />
            )}
            <button className={`glass-btn ${activeFilters ? 'is-active' : ''}`} onClick={() => setShowFilters((x) => !x)} aria-expanded={showFilters}>
              <Filter size={14} /> Filtros{activeFilters ? ` · ${activeFilters}` : ''}
            </button>
            <a className="glass-btn" href={crm.exportUrl('deals')} download title="Baixar todas as negociações numa planilha (abre no Excel)">
              <Download size={15} /> Exportar negociações
            </a>
            <button className="glass-btn glass-btn--icon" onClick={() => setTrashOpen(true)} title="Lixeira (excluídos nos últimos 30 dias)" aria-label="Abrir a lixeira">
              <Trash2 size={15} />
            </button>
            <span className="crm-grow" />
            <div data-tour="status">
              <Segmented
                value={status}
                onChange={setStatus}
                options={[
                  { value: 'open', label: 'Em andamento' },
                  { value: 'won', label: 'Vendidas' },
                  { value: 'lost', label: 'Perdidas' },
                ]}
              />
            </div>
          </div>

          {showFilters && (
            <div className="crm-filters glass lg-appear">
              {boot.seesAll && (
                <GlassSelect
                  value={filters.ownerId ?? ''}
                  onChange={(v) => setFilters((f) => ({ ...f, ownerId: v || undefined }))}
                  aria-label="Responsável"
                  options={[{ value: '', label: 'Qualquer responsável' }, ...boot.users.map((u) => ({ value: u.id, label: u.id === boot.me ? `${u.name} (eu)` : u.name }))]}
                />
              )}
              <GlassSelect
                value={filters.sourceId ?? ''}
                onChange={(v) => setFilters((f) => ({ ...f, sourceId: v || undefined }))}
                aria-label="Fonte"
                options={[{ value: '', label: 'Qualquer fonte' }, ...boot.sources.map((s) => ({ value: s.id, label: s.name }))]}
              />
              <GlassSelect
                value={String(filters.minRating ?? '')}
                onChange={(v) => setFilters((f) => ({ ...f, minRating: v || undefined }))}
                aria-label="Qualificação"
                options={[{ value: '', label: 'Qualquer qualificação' }, ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${'★'.repeat(n)}${n < 5 ? ' ou mais' : ''}` }))]}
              />
              {status === 'open' && (
                <GlassSelect
                  value={filters.attention ?? ''}
                  onChange={(v) => setFilters((f) => ({ ...f, attention: (v || undefined) as DealQuery['attention'] }))}
                  aria-label="Atenção"
                  options={[
                    { value: '', label: 'Todas' },
                    { value: 'overdue', label: 'Com tarefa atrasada' },
                    { value: 'no_task', label: 'Sem próxima tarefa' },
                    { value: 'stale', label: 'Paradas há 7+ dias' },
                  ]}
                />
              )}
              {activeFilters > 0 && (
                <button className="crm-link" onClick={() => setFilters({})}>
                  <X size={12} /> Limpar filtros
                </button>
              )}
            </div>
          )}

          {noDealsYet && (
            <motion.div className="crm-welcome glass" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <div>
                <h3>Sua primeira venda começa aqui</h3>
                <p>Cadastre um cliente e o que ele quer comprar. Leva uns 10 segundos — o resto você completa quando quiser.</p>
              </div>
              <button className="glass-btn glass-btn--primary" onClick={() => setCreate({})}>
                <Plus size={16} /> Criar minha primeira negociação
              </button>
            </motion.div>
          )}

          {status === 'open' ? (
            <Board pipeline={pipeline} deals={deals ?? []} onOpen={(d) => setOpenId(d.id)} onMove={move} onWin={win} onLose={setLosing} onNew={(stageId) => setCreate({ stageId })} />
          ) : (
            <div className="crm-closed">
              {(deals ?? []).map((d) => (
                <div key={d.id} className="crm-closed__item">
                  <Card deal={d} onOpen={() => setOpenId(d.id)} />
                  <button className="glass-btn crm-closed__reopen" onClick={() => reopen(d)} title="Voltar para o funil">
                    <RotateCcw size={13} /> Reabrir
                  </button>
                </div>
              ))}
              {deals?.length === 0 && (
                <p className="crm-muted crm-closed__empty">
                  {status === 'won' ? 'Nenhuma venda marcada ainda. Arraste um cartão até “Marcar venda”.' : 'Nenhuma negociação perdida. Que bom!'}
                </p>
              )}
            </div>
          )}
        </motion.div>
      )}

      {boot && (tab === 'contacts' || tab === 'organizations') && (
        <motion.div {...rise(2)} key={tab}>
          <PeopleList kind={tab} boot={boot} onOpenDeal={(d) => setOpenId(d.id)} onNewDeal={(c) => setCreate({ contact: c })} />
        </motion.div>
      )}

      {boot && tab === 'inbox' && (
        <motion.div {...rise(2)} key={tab}>
          <InboxView boot={boot} openContact={inboxContact} onOpenDeal={setOpenId} onNewDeal={(c) => setCreate({ contact: c })} onCounts={setInboxCounts} />
        </motion.div>
      )}

      {boot && tab === 'tasks' && (
        <motion.div {...rise(2)} key={tab}>
          <TasksView boot={boot} onOpenDeal={setOpenId} onChange={() => (refreshOverdue(), load())} />
        </motion.div>
      )}

      {boot && tab === 'reports' && (
        <motion.div {...rise(2)} key={tab}>
          <ReportsView boot={boot} />
        </motion.div>
      )}

      {boot && tab === 'settings' && (
        <motion.div {...rise(2)} key={tab}>
          <SettingsView
            boot={boot}
            onChanged={async () => {
              await reloadBoot()
              load()
            }}
          />
        </motion.div>
      )}

      {boot && tab === 'integrations' && (
        <motion.div {...rise(2)} key={tab}>
          <IntegrationsView boot={boot} onDataChanged={load} />
        </motion.div>
      )}

      {boot && pipeline && (
        <>
          <QuickCreate
            open={!!create}
            onClose={() => setCreate(null)}
            boot={boot}
            pipelineId={pipeline.id}
            stageId={create?.stageId}
            contact={create?.contact ?? null}
            onCreated={(d) => {
              created(d)
              if (create?.contact) setOpenId(d.id)
            }}
          />
          <DealPanel
            dealId={openId}
            boot={boot}
            onClose={() => setOpenId(null)}
            onChanged={replace}
            onDelete={remove}
            onWin={(d) => {
              setOpenId(null)
              win(d)
            }}
            onLose={setLosing}
          />
          <LoseDialog
            deal={losing}
            boot={boot}
            onClose={() => setLosing(null)}
            onConfirm={async (reason, note) => {
              await lose(losing!, reason, note)
              setOpenId(null)
            }}
          />
        </>
      )}
      <TrashDialog open={trashOpen} onClose={() => setTrashOpen(false)} onRestored={load} />
      <Tour steps={tours[tab].steps} open={tour.open && !create && !openId} onClose={tour.close} />
    </div>
  )
}
