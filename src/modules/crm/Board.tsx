import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Building2, CalendarClock, Clock, Plus, ThumbsDown, Trophy } from 'lucide-react'
import { brlShort, daysSince, dueLabel, isOverdue, type Deal, type Pipeline } from './api'
import { Avatar, ReachButtons, Stars } from './ui'

/** Where a card dropped between `before` and `after` lands (positions are floats). */
function between(before?: number, after?: number) {
  if (before === undefined && after === undefined) return 0
  if (before === undefined) return after! - 1
  if (after === undefined) return before + 1
  return (before + after) / 2
}

interface Drag {
  deal: Deal
  x: number
  y: number
  offX: number
  offY: number
  width: number
}

/**
 * Funil em colunas. Arrastar funciona com mouse e com o dedo (segure o cartão
 * por um instante no celular); ao arrastar aparecem "Marcar venda realizada / perdida".
 */
export function Board({
  pipeline,
  deals,
  onOpen,
  onMove,
  onWin,
  onLose,
  onNew,
}: {
  pipeline: Pipeline
  deals: Deal[]
  onOpen: (d: Deal) => void
  onMove: (d: Deal, stageId: string, position: number) => void
  onWin: (d: Deal) => void
  onLose: (d: Deal) => void
  onNew: (stageId: string) => void
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const [over, setOver] = useState<{ stage: string; index: number } | null>(null)
  const [zone, setZone] = useState<'won' | 'lost' | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const suppressClick = useRef(false)
  const live = useRef<{ over: { stage: string; index: number } | null; zone: 'won' | 'lost' | null }>({ over: null, zone: null })

  const byStage = (stageId: string) => deals.filter((d) => d.stageId === stageId).sort((a, b) => a.position - b.position)

  const startDrag = (e: React.PointerEvent, deal: Deal) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('a, button')) return
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const sx = e.clientX
    const sy = e.clientY
    const touch = e.pointerType === 'touch'
    let active = false
    let timer = 0

    const hit = (x: number, y: number) => {
      const el = document.elementFromPoint(x, y) as HTMLElement | null
      const z = ((el?.closest('[data-zone]') as HTMLElement | null)?.dataset.zone ?? null) as 'won' | 'lost' | null
      const col = el?.closest('[data-stage]') as HTMLElement | null
      let o: { stage: string; index: number } | null = null
      if (!z && col) {
        const cards = [...col.querySelectorAll<HTMLElement>('[data-card]')].filter((c) => c.dataset.card !== deal.id)
        let index = cards.length
        for (let i = 0; i < cards.length; i++) {
          const r = cards[i].getBoundingClientRect()
          if (y < r.top + r.height / 2) {
            index = i
            break
          }
        }
        o = { stage: col.dataset.stage!, index }
      }
      live.current = { over: o, zone: z }
      setOver((p) => (p?.stage === o?.stage && p?.index === o?.index ? p : o))
      setZone(z)
    }

    const activate = (x: number, y: number) => {
      active = true
      suppressClick.current = true
      navigator.vibrate?.(15)
      setDrag({ deal, x, y, offX: sx - rect.left, offY: sy - rect.top, width: rect.width })
      hit(x, y)
    }

    const noScroll = (ev: TouchEvent) => {
      if (active) ev.preventDefault()
    }

    const move = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - sx, ev.clientY - sy)
      if (!active) {
        if (touch) {
          if (dist > 8) cleanup() // it was a scroll, not a drag
          return
        }
        if (dist < 6) return
        activate(ev.clientX, ev.clientY)
      }
      setDrag((d) => d && { ...d, x: ev.clientX, y: ev.clientY })
      hit(ev.clientX, ev.clientY)
      // Near the board's edges, scroll it so far columns can be reached.
      const b = boardRef.current
      if (b) {
        const r = b.getBoundingClientRect()
        if (ev.clientX > r.right - 70) b.scrollLeft += 14
        else if (ev.clientX < r.left + 70) b.scrollLeft -= 14
      }
    }

    const finish = (commit: boolean) => {
      if (active && commit) {
        const { over: o, zone: z } = live.current
        if (z === 'won') onWin(deal)
        else if (z === 'lost') onLose(deal)
        else if (o) {
          const list = byStage(o.stage).filter((d) => d.id !== deal.id)
          const pos = between(list[o.index - 1]?.position, list[o.index]?.position)
          if (o.stage !== deal.stageId || pos !== deal.position) onMove(deal, o.stage, pos)
        }
      }
      cleanup()
    }
    const up = () => finish(true)
    const cancel = () => finish(false)
    const key = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') cancel()
    }

    function cleanup() {
      window.clearTimeout(timer)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', key)
      window.removeEventListener('touchmove', noScroll)
      live.current = { over: null, zone: null }
      setDrag(null)
      setOver(null)
      setZone(null)
      // The click that ends a drag must not open the card.
      window.setTimeout(() => (suppressClick.current = false), 0)
    }

    if (touch) {
      window.addEventListener('touchmove', noScroll, { passive: false })
      timer = window.setTimeout(() => activate(sx, sy), 320)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', key)
  }

  const dragId = drag?.deal.id

  return (
    <>
      <div className={`crm-board ${drag ? 'is-dragging' : ''}`} data-tour="columns" ref={boardRef}>
        {pipeline.stages.map((s, si) => {
          const list = byStage(s.id)
          const total = list.reduce((n, d) => n + d.valueCents, 0)
          const isOver = !!drag && over?.stage === s.id
          const visible = list.filter((d) => d.id !== dragId)
          return (
            <section key={s.id} data-stage={s.id} className={`crm-col ${isOver ? 'is-over' : ''}`} aria-label={`Etapa ${s.name}`}>
              <header className="crm-col__head">
                <span className="crm-col__step">{si + 1}</span>
                <div>
                  <h3>{s.name}</h3>
                  <small>
                    {list.length} {list.length === 1 ? 'negociação' : 'negociações'}
                    {total > 0 && ` · ${brlShort(total)}`}
                  </small>
                </div>
                <button className="crm-col__add" onClick={() => onNew(s.id)} aria-label={`Nova negociação em ${s.name}`} title="Nova negociação nesta etapa">
                  <Plus size={15} />
                </button>
              </header>
              <div className="crm-col__list">
                {list.map((d) => {
                  const i = visible.indexOf(d)
                  return (
                    <div key={d.id} className="crm-col__slot">
                      {isOver && i >= 0 && over!.index === i && <div className="crm-drop-hint" />}
                      <Card deal={d} dragging={d.id === dragId} onOpen={() => !suppressClick.current && onOpen(d)} onPointerDown={(e) => startDrag(e, d)} />
                    </div>
                  )
                })}
                {isOver && over!.index >= visible.length && <div className="crm-drop-hint" />}
                {list.length === 0 && !isOver && (
                  <button className="crm-col__empty" onClick={() => onNew(s.id)}>
                    {si === 0 ? 'Novos clientes entram aqui' : 'Arraste uma negociação para cá'}
                  </button>
                )}
              </div>
            </section>
          )
        })}
      </div>

      {createPortal(
        <>
          {drag && (
            <div className="crm-ghost" style={{ width: drag.width, transform: `translate(${drag.x - drag.offX}px, ${drag.y - drag.offY}px) rotate(2deg)` }}>
              <Card deal={drag.deal} onOpen={() => {}} />
            </div>
          )}
          <AnimatePresence>
            {drag && (
              <motion.div className="crm-closezones" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}>
                {(
                  [
                    ['lost', 'Marcar venda perdida', ThumbsDown],
                    ['won', 'Marcar venda realizada', Trophy],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <div key={id} data-zone={id} className={`crm-closezone crm-closezone--${id} ${zone === id ? 'is-over' : ''}`}>
                    <span className="crm-closezone__icon">
                      <Icon size={19} />
                    </span>
                    <span className="crm-closezone__text">
                      <b>{label}</b>
                      <small>Solte o card aqui</small>
                    </span>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </>,
        document.body,
      )}
    </>
  )
}

export function Card({
  deal: d,
  dragging,
  onOpen,
  onPointerDown,
}: {
  deal: Deal
  dragging?: boolean
  onOpen: () => void
  onPointerDown?: (e: React.PointerEvent) => void
}) {
  const days = daysSince(d.status === 'open' ? d.stageChangedAt : (d.closedAt ?? d.updatedAt))
  const age = d.status !== 'open' ? '' : days >= 14 ? 'is-late' : days >= 7 ? 'is-warn' : ''
  const client = [d.contact?.name, d.organization?.name].filter(Boolean)
  return (
    <article
      data-card={d.id}
      className={`crm-card ${dragging ? 'is-dragging' : ''} ${onPointerDown ? 'is-draggable' : ''} ${age} is-${d.status}`}
      onPointerDown={onPointerDown}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
      tabIndex={0}
      role="button"
      aria-label={`Abrir negociação ${d.title}`}
    >
      <div className="crm-card__top">
        <h4>{d.title}</h4>
        {d.valueCents > 0 && <b className="crm-card__value">{brlShort(d.valueCents)}</b>}
      </div>
      {client.length > 0 && (
        <p className="crm-card__client">
          {d.organization && <Building2 size={12} />}
          {client.join(' · ')}
        </p>
      )}
      {d.status === 'open' &&
        (d.nextTask ? (
          <p className={`crm-card__task ${isOverdue(d.nextTask.dueAt) ? 'is-late' : ''}`} title={`Próxima tarefa: ${d.nextTask.title}`}>
            <CalendarClock size={11} /> {isOverdue(d.nextTask.dueAt) ? 'Atrasada: ' : ''}
            {d.nextTask.title} · {dueLabel(d.nextTask.dueAt)}
          </p>
        ) : (
          <p className="crm-card__task is-none" title="Agende o próximo passo para não esquecer este cliente">
            <AlertTriangle size={11} /> Sem próxima tarefa
          </p>
        ))}
      <div className="crm-card__foot">
        <Avatar person={d.owner} size={22} />
        {d.rating > 0 && <Stars value={d.rating} size={11} />}
        <span className="crm-grow" />
        {d.status === 'open' ? (
          <span className={`crm-age ${age}`} title={`Há ${days} ${days === 1 ? 'dia' : 'dias'} nesta etapa`}>
            <Clock size={11} /> {days === 0 ? 'hoje' : `${days}d`}
          </span>
        ) : (
          <span className={`chip ${d.status === 'won' ? 'chip--up' : 'chip--down'}`}>{d.status === 'won' ? 'Vendida' : 'Perdida'}</span>
        )}
        <ReachButtons phone={d.contact?.phone} compact />
      </div>
    </article>
  )
}
