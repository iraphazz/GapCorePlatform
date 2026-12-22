import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  BadgeDollarSign,
  CalendarClock,
  ChevronDown,
  Clock,
  Download,
  FileSpreadsheet,
  Percent,
  Printer,
  ThumbsDown,
  Trophy,
  TrendingUp,
} from 'lucide-react'
import { GlassDatePicker } from '@/ui/GlassDatePicker'
import { GlassSelect } from '@/ui/GlassSelect'
import { brlCents, brlShort, crm, type Bootstrap, type Report, type ReportRow } from './api'
import { GoalsReport } from './Goals'
import { errMessage } from './ui'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function presetRange(p: string): [string, string] {
  const now = new Date()
  const to = iso(now)
  switch (p) {
    case '7d':
      return [iso(new Date(now.getTime() - 6 * 86_400_000)), to]
    case 'month':
      return [iso(new Date(now.getFullYear(), now.getMonth(), 1)), to]
    case 'lastmonth':
      return [iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), iso(new Date(now.getFullYear(), now.getMonth(), 0))]
    case '90d':
      return [iso(new Date(now.getTime() - 89 * 86_400_000)), to]
    case 'year':
      return [iso(new Date(now.getFullYear(), 0, 1)), to]
    default:
      return [iso(new Date(now.getTime() - 29 * 86_400_000)), to]
  }
}

function Tile({ icon: Icon, label, value, sub }: { icon: typeof Trophy; label: string; value: string; sub?: string }) {
  return (
    <div className="crm-rep__tile glass">
      <span className="crm-rep__tileicon">
        <Icon size={15} />
      </span>
      <small>{label}</small>
      <b>{value}</b>
      {sub && <em>{sub}</em>}
    </div>
  )
}

/** Horizontal bars, one series: magnitude by length; the value is written beside each bar. */
function Bars({ rows, value, label, empty }: { rows: ReportRow[]; value: (r: ReportRow) => number; label: (r: ReportRow) => string; empty: string }) {
  const max = Math.max(1, ...rows.map(value))
  if (rows.length === 0 || rows.every((r) => value(r) === 0)) return <p className="crm-muted">{empty}</p>
  return (
    <div className="crm-rep__bars" role="list">
      {rows.map((r) => (
        <div key={r.id + r.name} className="crm-rep__bar" role="listitem" title={`${r.name}: ${label(r)}`}>
          <span className="crm-rep__barname">{r.name}</span>
          <span className="crm-rep__bartrack">
            <span className="crm-rep__barfill" style={{ width: `${Math.max(value(r) > 0 ? 2 : 0, (value(r) / max) * 100)}%` }} />
          </span>
          <span className="crm-rep__barval">{label(r)}</span>
        </div>
      ))}
    </div>
  )
}

/** Vendas no período: one column per day/week (won value), hover shows the numbers. */
function Columns({ series }: { series: Report['series'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(1, ...series.map((s) => s.won))
  const h = hover !== null ? series[hover] : null
  if (series.every((s) => s.won === 0)) {
    const created = series.reduce((n, s) => n + s.created, 0)
    return (
      <p className="crm-muted">
        Nenhuma venda no período{created ? ` — mas entraram ${created} ${created === 1 ? 'negociação nova' : 'negociações novas'}` : ''}.
      </p>
    )
  }
  return (
    <div className="crm-rep__cols-wrap">
      <div className="crm-rep__cols" onMouseLeave={() => setHover(null)}>
        {series.map((s, i) => (
          <div key={s.date} className={`crm-rep__col ${hover === i ? 'is-hover' : ''}`} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${new Date(`${s.date}T12:00:00`).toLocaleDateString('pt-BR')}: ${brlCents(s.won)} vendidos, ${s.created} negociações novas`}>
            <span className="crm-rep__colfill" style={{ height: `${(s.won / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="crm-rep__colaxis">
        <span>{series[0] && new Date(`${series[0].date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span>
        <span>{series.at(-1) && new Date(`${series.at(-1)!.date}T12:00:00`).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</span>
      </div>
      <p className="crm-rep__tip" aria-live="polite">
        {h ? (
          <>
            <b>{new Date(`${h.date}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })}</b> · {brlCents(h.won)} vendidos · {h.created} novas
            {h.lost > 0 && ` · ${brlShort(h.lost)} perdidos`}
          </>
        ) : (
          <>Passe o mouse nas colunas para ver cada dia. Maior dia: {brlShort(max)}.</>
        )}
      </p>
    </div>
  )
}

const PRESETS = [
  { value: '7d', label: 'Últimos 7 dias' },
  { value: '30d', label: 'Últimos 30 dias' },
  { value: 'month', label: 'Este mês' },
  { value: 'lastmonth', label: 'Mês passado' },
  { value: '90d', label: 'Últimos 90 dias' },
  { value: 'year', label: 'Este ano' },
  { value: 'custom', label: 'Escolher datas…' },
]

const dateBR = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR')
/** 123456 cents → "1234,56": a number Excel in Portuguese reads as a number. */
const num = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')

/** The report on screen as a spreadsheet: one block per chart, ";"-separated, UTF-8 with BOM. */
function reportCSV(rep: Report, meta: { from: string; to: string; pipeline: string; owner: string }) {
  const rows: (string | number)[][] = [
    ['Relatório de vendas — GapCore CRM'],
    ['Período', `${dateBR(meta.from)} a ${dateBR(meta.to)}`],
    ['Funil', meta.pipeline],
    ['Responsável', meta.owner],
    [],
    ['Resumo'],
    ['Vendido (R$)', num(rep.won.value)],
    ['Vendas', rep.won.count],
    ['Conversão (%)', Math.round(rep.conversion)],
    ['Ticket médio (R$)', num(rep.avgTicket)],
    ['Tempo até vender (dias)', rep.won.count ? Math.max(1, Math.round(rep.avgCycleDays)) : ''],
    ['Em andamento (R$)', num(rep.open.value)],
    ['Negociações em andamento', rep.open.count],
    ['Perdido (R$)', num(rep.lost.value)],
    ['Perdas', rep.lost.count],
    ['Negociações novas', rep.created.count],
    ['Tarefas feitas', rep.tasksDone],
    ['Tarefas atrasadas agora', rep.tasks.overdue],
    [],
    ['Vendas no período'],
    ['Data', 'Vendido (R$)', 'Negociações novas', 'Perdido (R$)'],
    ...rep.series.map((s) => [dateBR(s.date), num(s.won), s.created, num(s.lost)]),
    [],
    ['Funil agora'],
    ['Etapa', 'Negociações', 'Valor (R$)'],
    ...rep.stages.map((r) => [r.name, r.count, num(r.value)]),
    [],
    ['Por vendedor'],
    ['Responsável', 'Vendido (R$)', 'Vendas', 'Perdas', 'Conversão (%)', 'Em andamento', 'Valor em andamento (R$)', 'Tarefas feitas'],
    ...rep.owners.map((o) => [o.name, num(o.wonValue), o.won, o.lost, o.won + o.lost ? Math.round((o.won * 100) / (o.won + o.lost)) : '', o.open, num(o.openValue), o.tasksDone]),
    [],
    ['De onde vêm as vendas'],
    ['Fonte', 'Vendido (R$)', 'Negociações novas'],
    ...rep.sources.map((r) => [r.name, num(r.wonValue), r.count]),
    [],
    ['Motivos de perda'],
    ['Motivo', 'Perdas'],
    ...rep.lossReasons.map((r) => [r.name, r.count]),
    [],
    ['Previsão de fechamento'],
    ['Mês', 'Valor (R$)', 'Negociações'],
    ...rep.forecast.map((r) => [r.name, num(r.value), r.count]),
  ]
  const cell = (v: string | number) => {
    const s = String(v)
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n')
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** "Exportar relatório": the numbers on screen as a spreadsheet, or a PDF via print. */
function ExportMenu({ onCSV }: { onCSV: () => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', off)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', off)
      window.removeEventListener('keydown', esc)
    }
  }, [open])
  return (
    <div className="crm-rep__export" ref={box}>
      <button className="glass-btn" onClick={() => setOpen((x) => !x)} aria-expanded={open} aria-haspopup="menu">
        <Download size={14} /> Exportar relatório <ChevronDown size={14} className={`crm-rep__chev ${open ? 'is-open' : ''}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="gsel-pop crm-rep__exportmenu"
            role="menu"
            initial={{ opacity: 0, scale: 0.94, y: -8, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.96, y: -6, filter: 'blur(6px)', transition: { duration: 0.14 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 34, mass: 0.7 }}
          >
            <button
              role="menuitem"
              className="gsel-opt"
              onClick={() => {
                setOpen(false)
                onCSV()
              }}
            >
              <FileSpreadsheet size={16} className="gsel-opt__icon" />
              <span className="gsel-opt__text">
                Planilha (Excel)
                <small>Todos os números do período, por seção</small>
              </span>
            </button>
            <button
              role="menuitem"
              className="gsel-opt"
              onClick={() => {
                setOpen(false)
                setTimeout(() => window.print(), 150)
              }}
            >
              <Printer size={16} className="gsel-opt__icon" />
              <span className="gsel-opt__text">
                PDF ou impressão
                <small>O relatório como está na tela</small>
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function ReportsView({ boot }: { boot: Bootstrap }) {
  const [preset, setPreset] = useState('30d')
  const [[from, to], setRange] = useState(() => presetRange('30d'))
  const [pipelineId, setPipelineId] = useState('')
  const [ownerId, setOwnerId] = useState('')
  const [rep, setRep] = useState<Report | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    setError('')
    crm
      .report({ from, to, pipelineId: pipelineId || undefined, ownerId: ownerId || undefined })
      .then(setRep)
      .catch((err) => setError(errMessage(err)))
  }, [from, to, pipelineId, ownerId])

  const stages = useMemo(() => rep?.stages ?? [], [rep])

  return (
    <div className="crm-rep">
      <div className="crm-toolbar">
        <span data-tour="report-period">
          <GlassSelect
            value={preset}
            aria-label="Período"
            options={PRESETS}
            onChange={(v) => {
              setPreset(v)
              if (v !== 'custom') setRange(presetRange(v))
            }}
          />
        </span>
        {preset === 'custom' && (
          <span className="crm-rep__dates">
            <GlassDatePicker variant="pill" value={from} max={to} onChange={(v) => v && setRange([v, to])} aria-label="De" />
            até
            <GlassDatePicker variant="pill" value={to} min={from} onChange={(v) => v && setRange([from, v])} aria-label="Até" />
          </span>
        )}
        {boot.pipelines.length > 1 && (
          <GlassSelect
            value={pipelineId}
            onChange={setPipelineId}
            aria-label="Funil"
            options={[{ value: '', label: 'Todos os funis' }, ...boot.pipelines.map((p) => ({ value: p.id, label: p.name }))]}
          />
        )}
        {boot.seesAll && (
          <GlassSelect
            value={ownerId}
            onChange={setOwnerId}
            aria-label="Responsável"
            options={[{ value: '', label: 'Toda a equipe' }, ...boot.users.map((u) => ({ value: u.id, label: u.id === boot.me ? `${u.name} (eu)` : u.name }))]}
          />
        )}
        <span className="crm-grow" />
        {rep && (
          <ExportMenu
            onCSV={() =>
              download(
                `gapcore-relatorio-${from}-a-${to}.csv`,
                reportCSV(rep, {
                  from,
                  to,
                  pipeline: boot.pipelines.find((p) => p.id === pipelineId)?.name ?? 'Todos os funis',
                  owner: boot.users.find((u) => u.id === ownerId)?.name ?? (boot.seesAll ? 'Toda a equipe' : (boot.users.find((u) => u.id === boot.me)?.name ?? '')),
                }),
              )
            }
          />
        )}
      </div>
      <p className="crm-rep__printhead">
        Relatório de vendas · {dateBR(from)} a {dateBR(to)}
        {pipelineId && ` · ${boot.pipelines.find((p) => p.id === pipelineId)?.name}`}
        {ownerId && ` · ${boot.users.find((u) => u.id === ownerId)?.name}`}
      </p>
      {error && <p className="crm-alert">{error}</p>}
      {!rep && !error && <p className="crm-muted">Carregando…</p>}
      {rep && (
        <>
          <div className="crm-rep__tiles">
            <Tile icon={Trophy} label="Vendido" value={brlShort(rep.won.value)} sub={`${rep.won.count} ${rep.won.count === 1 ? 'venda' : 'vendas'}`} />
            <Tile icon={Percent} label="Conversão" value={`${Math.round(rep.conversion)}%`} sub={`${rep.won.count} de ${rep.won.count + rep.lost.count} ${rep.won.count + rep.lost.count === 1 ? 'fechada' : 'fechadas'}`} />
            <Tile icon={BadgeDollarSign} label="Ticket médio" value={rep.avgTicket ? brlShort(rep.avgTicket) : '—'} />
            <Tile icon={Clock} label="Tempo até vender" value={rep.won.count ? `${Math.max(1, Math.round(rep.avgCycleDays))} ${Math.round(rep.avgCycleDays) <= 1 ? 'dia' : 'dias'}` : '—'} sub="média" />
            <Tile icon={TrendingUp} label="Em andamento" value={brlShort(rep.open.value)} sub={`${rep.open.count} negociações`} />
            <Tile icon={ThumbsDown} label="Perdido" value={brlShort(rep.lost.value)} sub={`${rep.lost.count} ${rep.lost.count === 1 ? 'perda' : 'perdas'}`} />
            <Tile icon={CalendarClock} label="Tarefas" value={`${rep.tasksDone} ${rep.tasksDone === 1 ? 'feita' : 'feitas'}`} sub={rep.tasks.overdue ? `${rep.tasks.overdue} atrasadas agora` : 'nenhuma atrasada'} />
          </div>

          <div className="crm-rep__grid">
            <GoalsReport boot={boot} />
            <section className="crm-rep__card glass crm-rep__card--wide">
              <h3>Vendas no período</h3>
              <Columns series={rep.series} />
            </section>
            <section className="crm-rep__card glass">
              <h3>Funil agora</h3>
              <p className="crm-muted">Negociações em andamento em cada etapa.</p>
              <Bars rows={stages} value={(r) => r.count} label={(r) => `${r.count} · ${brlShort(r.value)}`} empty="Nenhuma negociação em andamento." />
            </section>
            <section className="crm-rep__card glass">
              <h3>Motivos de perda</h3>
              <Bars rows={rep.lossReasons} value={(r) => r.count} label={(r) => `${r.count}`} empty="Nenhuma perda no período. 👏" />
            </section>
            <section className="crm-rep__card glass crm-rep__card--wide">
              <h3>Por vendedor</h3>
              <div className="crm-rep__table" role="table">
                <div className="crm-rep__tr is-head" role="row">
                  <span>Responsável</span>
                  <span>Vendido</span>
                  <span>Vendas</span>
                  <span>Perdas</span>
                  <span>Conversão</span>
                  <span>Em andamento</span>
                  <span>Tarefas feitas</span>
                </div>
                {rep.owners.map((o) => (
                  <div key={o.id || 'none'} className="crm-rep__tr" role="row">
                    <span>{o.name}</span>
                    <b>{brlShort(o.wonValue)}</b>
                    <span>{o.won}</span>
                    <span>{o.lost}</span>
                    <span>{o.won + o.lost ? `${Math.round((o.won * 100) / (o.won + o.lost))}%` : '—'}</span>
                    <span>
                      {o.open} · {brlShort(o.openValue)}
                    </span>
                    <span>{o.tasksDone}</span>
                  </div>
                ))}
                {rep.owners.length === 0 && <p className="crm-muted">Sem dados.</p>}
              </div>
            </section>
            <section className="crm-rep__card glass">
              <h3>De onde vêm as vendas</h3>
              <Bars rows={rep.sources} value={(r) => r.wonValue} label={(r) => `${brlShort(r.wonValue)} · ${r.count} novas`} empty="Nenhuma venda no período." />
            </section>
            <section className="crm-rep__card glass">
              <h3>Previsão de fechamento</h3>
              <p className="crm-muted">Valor em andamento pela data prevista.</p>
              <Bars rows={rep.forecast} value={(r) => r.value} label={(r) => `${brlShort(r.value)} · ${r.count}`} empty="Nenhuma negociação em andamento." />
            </section>
          </div>
        </>
      )}
    </div>
  )
}
