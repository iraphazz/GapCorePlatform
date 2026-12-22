import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Building2, LogOut, UserCog, UserRound } from 'lucide-react'
import { canViewTeam, ROLE_LABEL, signOut, useSession, type Session } from '@/core/auth'
import { useShell } from '@/core/shell'
import { Magnetic } from '@/ui/Magnetic'
import { ProfilePrefs } from './ProfilePrefs'

/** Avatar button with a glass popover: who is signed in, profile, sign out. */
export function ProfileMenu() {
  const session = useSession()
  const { navigate } = useShell()
  const [open, setOpen] = useState(false)
  const [prefs, setPrefs] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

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

  if (!session) return null

  return (
    <div className="profile" ref={ref}>
      <Magnetic strength={0.2}>
        <button
          className="avatar"
          aria-label="Perfil"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <AvatarContent session={session} />
        </button>
      </Magnetic>
      <AnimatePresence>
        {open && (
          <motion.div
            className="profile__menu glass glass--strong"
            role="menu"
            initial={{ opacity: 0, y: -8, scale: 0.95, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
            exit={{ opacity: 0, y: -6, scale: 0.97, filter: 'blur(4px)' }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
          >
            <div className="profile__who">
              <span className="avatar avatar--sm">
                <AvatarContent session={session} />
              </span>
              <div>
                <b>{session.name}</b>
                <small>{session.email}</small>
              </div>
            </div>
            <div className="profile__company">
              <Building2 size={14} />
              <span>{session.company.name}</span>
              <span className="chip">{ROLE_LABEL[session.role]}</span>
            </div>
            <button
              role="menuitem"
              className="profile__item"
              onClick={() => {
                setOpen(false)
                setPrefs(true)
              }}
            >
              <UserRound size={16} /> Meu perfil
            </button>
            {canViewTeam(session) && (
              <button
                role="menuitem"
                className="profile__item"
                onClick={() => {
                  setOpen(false)
                  navigate('equipe')
                }}
              >
                <UserCog size={16} /> Equipe
              </button>
            )}
            <button
              role="menuitem"
              className="profile__item profile__item--danger"
              onClick={() => {
                setOpen(false)
                signOut()
              }}
            >
              <LogOut size={16} /> Sair
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{prefs && <ProfilePrefs session={session} onClose={() => setPrefs(false)} />}</AnimatePresence>
    </div>
  )
}

/** Google photo when there is one, initials otherwise (or if the photo fails). */
function AvatarContent({ session }: { session: Session }) {
  const [broken, setBroken] = useState(false)
  if (!session.picture || broken) return <>{session.initials}</>
  return <img src={session.picture} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
}
