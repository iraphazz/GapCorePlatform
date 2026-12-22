import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlarmClock, Bell, BellOff, CheckCheck, ClipboardList, FileText, Hourglass, MessageCircle, Sparkles, Target, Trophy, UserPlus, Zap, type LucideIcon } from 'lucide-react'
import { api } from '@/core/api'
import { useShell } from '@/core/shell'
import { Magnetic } from '@/ui/Magnetic'
import { Toggle } from './login/controls'

type Kind = 'lead' | 'assigned' | 'task' | 'reminder' | 'message' | 'won' | 'waiting' | 'automation' | 'proposal' | 'goal'

interface Item {
  id: string
  kind: Kind
  title: string
  body?: string
  link: string
  read: boolean
  createdAt: string
}

interface Feed {
  items: Item[]
  unread: number
  email: boolean
}

const ICON: Record<Kind, { icon: LucideIcon; hue: number }> = {
  lead: { icon: Sparkles, hue: 266 },
  assigned: { icon: UserPlus, hue: 210 },
  task: { icon: ClipboardList, hue: 190 },
  reminder: { icon: AlarmClock, hue: 32 },
  message: { icon: MessageCircle, hue: 145 },
  won: { icon: Trophy, hue: 48 },
  waiting: { icon: Hourglass, hue: 18 },
  automation: { icon: Zap, hue: 266 },
  proposal: { icon: FileText, hue: 152 },
  goal: { icon: Target, hue: 32 },
}

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'agora'
  if (s < 3600) return `há ${Math.floor(s / 60)} min`
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`
  const d = Math.floor(s / 86400)
  return d === 1 ? 'ontem' : `há ${d} dias`
}

/** The bell: new leads, tasks and reminders, messages and sales, for the person signed in. */
export function Notifications() {
  const { navigate, toast } = useShell()
  const [feed, setFeed] = useState<Feed | null>(null)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  // Ids already shown in the list (null before the first load): only ones
  // never seen before get a toast.
  const known = useRef<Set<string> | null>(null)
  const openRef = useRef(open)
  openRef.current = open

  const load = useCallback(() => {
    api<Feed>('/notifications')
      .then((f) => {
        // Something new arrived while the menu was closed: say so once.
        const fresh = known.current ? f.items.filter((i) => !i.read && !known.current!.has(i.id)) : []
        if (fresh.length && !openRef.current) {
          const more = fresh.length > 1 ? ` (+${fresh.length - 1})` : ''
          toast(fresh[0].title + more, { icon: ICON[fresh[0].kind]?.icon ?? Bell })
        }
        known.current = new Set([...(known.current ?? []), ...f.items.map((i) => i.id)])
        setFeed(f)
      })
      .catch(() => {})
  }, [toast])

  useEffect(() => {
    load()
    const t = window.setInterval(() => document.visibilityState === 'visible' && load(), 30_000)
    const again = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', again)
    return () => {
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', again)
    }
  }, [load])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  function markRead(ids: string[] | 'all') {
    if (!feed) return
    const all = ids === 'all'
    setFeed({
      ...feed,
      items: feed.items.map((i) => (all || ids.includes(i.id) ? { ...i, read: true } : i)),
      unread: all ? 0 : Math.max(0, feed.unread - feed.items.filter((i) => !i.read && ids.includes(i.id)).length),
    })
    api('/notifications/read', { body: all ? { all: true } : { ids } }).catch(() => load())
  }

  function openItem(i: Item) {
    if (!i.read) markRead([i.id])
    setOpen(false)
    navigate(i.link)
  }

  function setEmail(on: boolean) {
    if (!feed) return
    setFeed({ ...feed, email: on })
    api('/notifications/prefs', { method: 'PUT', body: { email: on } })
      .then(() => toast(on ? 'Lembretes e leads novos também chegam por e-mail' : 'E-mails de aviso desligados', { icon: on ? Bell : BellOff }))
      .catch(() => load())
  }

  const unread = feed?.unread ?? 0

  return (
    <div className="notif" ref={ref}>
      <Magnetic>
        <button
          className="glass-btn glass-btn--icon topbar__bell"
          aria-label={unread ? `Notificações: ${unread} não lidas` : 'Notificações'}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setOpen((o) => !o)
            if (!open) load()
          }}
        >
          <Bell size={17} />
          {unread > 0 && <span className="notif__badge">{unread > 9 ? '9+' : unread}</span>}
        </button>
      </Magnetic>
      <AnimatePresence>
        {open && (
          <motion.div
            className="notif__menu glass glass--strong"
            role="dialog"
            aria-label="Notificações"
            initial={{ opacity: 0, y: -8, scale: 0.95, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
            exit={{ opacity: 0, y: -6, scale: 0.97, filter: 'blur(4px)' }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          >
            <header className="notif__head">
              <b>Notificações</b>
              {unread > 0 && (
                <button className="notif__all" onClick={() => markRead('all')}>
                  <CheckCheck size={14} /> Marcar todas como lidas
                </button>
              )}
            </header>

            <div className="notif__list">
              {!feed ? (
                <p className="notif__empty">
                  <span className="spinner" aria-hidden /> Carregando…
                </p>
              ) : !feed.items.length ? (
                <p className="notif__empty">
                  Tudo em dia. Avisamos aqui quando chegar um lead, uma mensagem ou uma tarefa para você — e 15 minutos antes de
                  cada tarefa.
                </p>
              ) : (
                feed.items.map((i) => {
                  const k = ICON[i.kind] ?? { icon: Bell, hue: 266 }
                  return (
                    <button key={i.id} className={`notif__item ${i.read ? '' : 'is-unread'}`} onClick={() => openItem(i)}>
                      <span className="notif__icon" style={{ ['--h' as string]: k.hue }}>
                        <k.icon size={15} />
                      </span>
                      <span className="notif__text">
                        <b>{i.title}</b>
                        {i.body && <small>{i.body}</small>}
                        <time dateTime={i.createdAt}>{ago(i.createdAt)}</time>
                      </span>
                    </button>
                  )
                })
              )}
            </div>

            {feed && (
              <footer className="notif__foot">
                <Toggle checked={feed.email} onChange={setEmail} label="Lembretes e leads novos também por e-mail" />
              </footer>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
