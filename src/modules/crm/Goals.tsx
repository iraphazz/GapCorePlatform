import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, Loader2, Target } from 'lucide-react'
import { useShell } from '@/core/shell'
import { Widget } from '@/ui/Widget'
import { EmptyState } from '@/ui/EmptyState'
import { addMonths, brlCents, brlShort, goals as api, monthLabel, monthOf, type Bootstrap, type GoalCell, type GoalMetric, type Goals } from './api'
import { useCrmHome } from './home'
import { Avatar, errMessage } from './ui'
import './widgets/goal.css'

const fmt = (m: GoalMetric, v: number) => (m === 'revenue' ? brlShort(v) : `${v} ${v === 1 ? 'venda' : 'vendas'}`)

/** A progress bar with the projection as a fainter mark. */
function Progress({ c }: { c: GoalCell }) {
  const done = Math.min(100, c.percent)
  const ahead = Math.min(100, c.projectedPercent)
  const tone = c.percent >= 100 ? 'is-done' : c.projectedPercent >= 100 ? 'is-on' : c.projectedPercent >= 70 ? 'is-near' : 'is-behind'
  return (
    <span className={`crm-goal__bar ${tone}`} aria-hidden>
      <span className="crm-goal__ahead" style={{ width: `${ahead}%` }} />
      <span className="crm-goal__done" style={{ width: `${done}%` }} />
    </span>
  )
}

/** "No ritmo atual fecha R$ X, Y% da meta" (or how the month ended). */
function pace(m: GoalMetric, c: GoalCell, over: boolean) {
  if (!c.target) return ''
  if (over) return c.percent >= 100 ? `Meta batida: ${Math.round(c.percent)}%` : `Fechou em ${Math.round(c.percent)}% da meta`
  return `No ritmo atual fecha ${fmt(m, c.projected)}, ${Math.round(c.projectedPercent)}% da meta`
}

function MonthPicker({ month, onChange, min, max }: { month: string; onChange: (m: string) => void; min?: string; max?: string }) {
  return (
    <span className="crm-goal__month">
      <button className="glass-btn glass-btn--icon" onClick={() => onChange(addMonths(month, -1))} disabled={!!min && month <= min} aria-label="Mês anterior">
        <ChevronLeft size={15} />
      </button>
      <b>{monthLabel(month)}</b>
      <button className="glass-btn glass-btn--icon" onClick={() => onChange(addMonths(month, 1))} disabled={!!max && month >= max} aria-label="Próximo mês">
        <ChevronRight size={15} />
      </button>
    </span>
  )
}

/* ── Relatórios: Meta × realizado ──────────────────────────────────────── */

export function GoalsReport({ boot }: { boot: Bootstrap }) {
  const [month, setMonth] = useState(monthOf())
  const [g, setG] = useState<Goals | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    setError('')
    api
      .get(month)
      .then(setG)
      .catch((err) => setError(errMessage(err)))
  }, [month])
  const now = monthOf()
  const over = month < now
  const rows = g?.rows.filter((r) => r.revenue.target || r.deals.target || r.revenue.achieved || r.deals.achieved) ?? []
  const anyGoal = g?.rows.some((r) => r.revenue.target || r.deals.target)
  return (
    <section className="crm-rep__card glass crm-rep__card--wide crm-goals">
      <div className="crm-goals__head">
        <h3>
          <Target size={16} /> Meta × realizado
        </h3>
        <MonthPicker month={month} onChange={setMonth} max={now} />
      </div>
      <p className="crm-muted">
        Vendas ganhas no mês (horário de Brasília).
        {g && !over && month === now && ` Dia ${Math.floor(g.daysElapsed) + 1} de ${g.daysInMonth}.`}
      </p>
      {error && <p className="crm-alert">{error}</p>}
      {!g && !error && <Loader2 size={16} className="crm-spin" />}
      {g && !anyGoal && (
        <p className="crm-muted">
          Nenhuma meta para {monthLabel(month).toLowerCase()}.{boot.seesAll ? ' Defina em Configurações → Metas.' : ' Seu gestor define as metas.'}
        </p>
      )}
      {g && anyGoal && (
        <div className="crm-goals__rows">
          {rows.map((r) => (
            <div key={r.user?.id ?? 'team'} className={`crm-goals__row ${r.user ? '' : 'is-team'}`}>
              <span className="crm-goals__who">
                {r.user ? <Avatar person={r.user} size={24} /> : <Target size={18} />}
                <b>{r.user ? (r.user.id === boot.me ? `${r.user.name} (você)` : r.user.name) : 'Equipe'}</b>
              </span>
              {(['revenue', 'deals'] as const).map((m) =>
                r[m].target ? (
                  <div key={m} className="crm-goals__cell">
                    <span className="crm-goals__nums">
                      <b>{fmt(m, r[m].achieved)}</b> de {fmt(m, r[m].target)} · {Math.round(r[m].percent)}%
                    </span>
                    <Progress c={r[m]} />
                    <small>{pace(m, r[m], over)}</small>
                  </div>
                ) : (
                  <div key={m} className="crm-goals__cell is-empty">
                    <span className="crm-goals__nums">
                      {fmt(m, r[m].achieved)} <small>sem meta de {m === 'revenue' ? 'receita' : 'vendas'}</small>
                    </span>
                  </div>
                ),
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

/* ── Configurações: Metas ──────────────────────────────────────────────── */

const toCents = (v: string) => Math.round(Number(v.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '') || 0) * 100)
const centsText = (c: number) => (c ? (c / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '')

function GoalInput({ value, metric, onSave, label }: { value: number; metric: GoalMetric; onSave: (v: number) => Promise<void>; label: string }) {
  const show = metric === 'revenue' ? centsText(value) : value ? String(value) : ''
  const [v, setV] = useState(show)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    setV(show)
  }, [show])
  const commit = async () => {
    const n = metric === 'revenue' ? toCents(v) : Math.max(0, Math.round(Number(v.replace(/\D/g, '') || 0)))
    if (n === value) return setV(show)
    setBusy(true)
    try {
      await onSave(n)
    } finally {
      setBusy(false)
    }
  }
  return (
    <label className="crm-goal__input">
      {metric === 'revenue' && <span>R$</span>}
      <input
        value={v}
        inputMode={metric === 'revenue' ? 'decimal' : 'numeric'}
        placeholder="Sem meta"
        aria-label={label}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      {busy && <Loader2 size={13} className="crm-spin" />}
    </label>
  )
}

export function GoalsSettings() {
  const { toast } = useShell()
  const now = monthOf()
  const [month, setMonth] = useState(now)
  const [g, setG] = useState<Goals | null>(null)
  const [copying, setCopying] = useState(false)
  useEffect(() => {
    setG(null)
    api
      .get(month)
      .then(setG)
      .catch((err) => toast(errMessage(err)))
  }, [month, toast])

  const save = async (userId: string, metric: GoalMetric, target: number) => {
    try {
      setG(await api.set({ month, userId, metric, target }))
      toast(target ? 'Meta salva' : 'Meta removida', { tone: 'success', icon: Target })
    } catch (err) {
      toast(errMessage(err))
    }
  }

  const copyPrevious = async () => {
    setCopying(true)
    try {
      const prev = await api.get(addMonths(month, -1))
      let n = 0
      let last: Goals | null = null
      for (const r of prev.rows) {
        for (const m of ['revenue', 'deals'] as const) {
          const cur = g?.rows.find((x) => (x.user?.id ?? '') === (r.user?.id ?? ''))
          if (r[m].target && !cur?.[m].target) {
            last = await api.set({ month, userId: r.user?.id ?? '', metric: m, target: r[m].target })
            n++
          }
        }
      }
      if (last) setG(last)
      toast(n ? `${n} ${n === 1 ? 'meta copiada' : 'metas copiadas'} de ${monthLabel(addMonths(month, -1)).toLowerCase()}` : 'Nada para copiar do mês anterior.', {
        tone: n ? 'success' : undefined,
      })
    } catch (err) {
      toast(errMessage(err))
    } finally {
      setCopying(false)
    }
  }

  return (
    <div className="crm-set__box crm-goalset">
      <div className="crm-set__head">
        <Target size={15} />
        <b>Metas do mês</b>
        <span className="crm-grow" />
        <MonthPicker month={month} onChange={setMonth} min={addMonths(now, -12)} max={addMonths(now, 12)} />
      </div>
      <p className="crm-muted">
        Quanto cada pessoa (e a equipe toda) deve vender no mês. O vendedor vê só a própria meta, na tela inicial e em Relatórios, e o sino avisa quando passa de 50% e
        de 100%.
      </p>
      {!g ? (
        <Loader2 size={16} className="crm-spin" />
      ) : (
        <div className="crm-goalset__table" role="table">
          <div className="crm-goalset__tr is-head" role="row">
            <span>Quem</span>
            <span>Receita</span>
            <span>Quantidade de vendas</span>
          </div>
          {g.rows.map((r) => (
            <div key={r.user?.id ?? 'team'} className={`crm-goalset__tr ${r.user ? '' : 'is-team'}`} role="row">
              <span className="crm-goals__who">
                {r.user ? <Avatar person={r.user} size={22} /> : <Target size={16} />}
                <b>{r.user ? r.user.name : 'Equipe (total)'}</b>
              </span>
              <GoalInput value={r.revenue.target} metric="revenue" label={`Meta de receita de ${r.user?.name ?? 'equipe'}`} onSave={(v) => save(r.user?.id ?? '', 'revenue', v)} />
              <GoalInput value={r.deals.target} metric="deals" label={`Meta de vendas de ${r.user?.name ?? 'equipe'}`} onSave={(v) => save(r.user?.id ?? '', 'deals', v)} />
            </div>
          ))}
        </div>
      )}
      <button className="crm-link crm-goalset__copy" onClick={copyPrevious} disabled={copying || !g}>
        {copying ? <Loader2 size={12} className="crm-spin" /> : <Copy size={12} />} Copiar as metas de {monthLabel(addMonths(month, -1)).toLowerCase()}
      </button>
      <small className="crm-muted">Deixe em branco para não ter meta. A meta da equipe é independente da soma das metas individuais.</small>
    </div>
  )
}

/* ── Tela inicial: Minha meta / Meta da equipe ─────────────────────────── */

export function GoalWidget() {
  const { navigate } = useShell()
  const { data, loading } = useCrmHome()
  const goal = data?.goal
  if (!loading && !goal) return null
  const c = goal?.cell
  return (
    <Widget title={goal?.team ? 'Meta da equipe' : 'Minha meta'} subtitle={goal ? monthLabel(goal.month) : ''} className="crm-goal-widget" radius={28}>
      {!goal || !c ? (
        <EmptyState icon={Target} loading compact />
      ) : (
        <button className="crm-goal-widget__body" onClick={() => navigate('crm/reports')}>
          <span className="crm-goal-widget__pct">{Math.round(c.percent)}%</span>
          <span className="crm-goal-widget__nums">
            {goal.metric === 'revenue' ? `${brlCents(c.achieved)} de ${brlCents(c.target)}` : `${c.achieved} de ${c.target} vendas`}
          </span>
          <Progress c={c} />
          <small>{pace(goal.metric, c, false)}</small>
        </button>
      )}
    </Widget>
  )
}
