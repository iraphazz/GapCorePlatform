import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, CornerDownLeft, House, Search, UserCog, UserPlus, type LucideIcon } from 'lucide-react'
import { canManageTeam, canViewTeam, useSession } from '@/core/auth'
import { useAvailableModules } from '@/core/modules/access'
import { useShell } from '@/core/shell'
import { Glass } from '@/ui/Glass'

interface Item {
  id: string
  label: string
  group: string
  hint?: string
  icon: LucideIcon
  hue: number
  keywords: string
  run: () => void
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')

/** ⌘K / Ctrl+K launcher. Every module contributes its navigation entry and commands. */
export function CommandPalette() {
  const shell = useShell()
  const { paletteOpen, setPaletteOpen } = shell
  const modules = useAvailableModules()
  const session = useSession()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(!paletteOpen)
      } else if (e.key === 'Escape' && paletteOpen) {
        setPaletteOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [paletteOpen, setPaletteOpen])

  useEffect(() => {
    if (paletteOpen) {
      setQuery('')
      setIndex(0)
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [paletteOpen])

  const items = useMemo<Item[]>(() => {
    const close = () => setPaletteOpen(false)
    const nav: Item[] = [
      { id: 'go-home', label: 'Início', group: 'Navegar', icon: House, hue: 266, keywords: 'home inicio', run: () => shell.navigate('home') },
      ...modules.map((m) => ({
        id: `go-${m.id}`,
        label: m.name,
        hint: m.tagline,
        group: 'Navegar',
        icon: m.icon,
        hue: m.hue,
        keywords: `${m.name} ${m.tagline}`,
        run: () => shell.navigate(m.id),
      })),
      ...(canViewTeam(session)
        ? [{ id: 'go-team', label: 'Equipe', hint: 'Pessoas, papéis e convites', group: 'Navegar', icon: UserCog, hue: 266, keywords: 'equipe time usuarios pessoas papeis permissoes', run: () => shell.navigate('equipe') }]
        : []),
    ]
    const cmds: Item[] = modules.flatMap((m) =>
      (m.commands ?? []).map((c) => ({
        id: `${m.id}:${c.id}`,
        label: c.label,
        hint: c.hint ?? m.name,
        group: 'Ações',
        icon: c.icon ?? m.icon,
        hue: m.hue,
        keywords: `${c.label} ${m.name} ${(c.keywords ?? []).join(' ')}`,
        run: () => c.run(shell),
      })),
    )
    if (canManageTeam(session)) {
      cmds.push({ id: 'team:invite', label: 'Convidar pessoa', hint: 'Equipe', group: 'Ações', icon: UserPlus, hue: 266, keywords: 'convidar convite usuario pessoa email equipe', run: () => shell.navigate('equipe') })
    }
    return [...nav, ...cmds].map((it) => ({
      ...it,
      run: () => {
        close()
        it.run()
      },
    }))
  }, [modules, session, shell, setPaletteOpen])

  const filtered = useMemo(() => {
    const q = normalize(query.trim())
    if (!q) return items
    return items.filter((it) => q.split(/\s+/).every((t) => normalize(it.keywords).includes(t)))
  }, [items, query])

  useEffect(() => setIndex(0), [query])

  const groups = filtered.reduce<Record<string, Item[]>>((acc, it) => {
    ;(acc[it.group] ||= []).push(it)
    return acc
  }, {})

  return (
    <AnimatePresence>
      {paletteOpen && (
        <motion.div
          className="palette"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onPointerDown={(e) => e.target === e.currentTarget && setPaletteOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -20, filter: 'blur(8px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
            exit={{ opacity: 0, scale: 0.96, y: -10, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          >
            <Glass className="palette__box" strong radius={26} refract={{ bezel: 24, strength: 44 }} refractMode="always">
              <div className="palette__input">
                <Search size={18} />
                <input
                  ref={inputRef}
                  value={query}
                  placeholder="O que você procura?"
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault()
                      setIndex((i) => Math.min(i + 1, filtered.length - 1))
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault()
                      setIndex((i) => Math.max(i - 1, 0))
                    } else if (e.key === 'Enter') {
                      filtered[index]?.run()
                    }
                  }}
                />
                <span className="kbd">esc</span>
              </div>
              <div className="palette__list">
                {filtered.length === 0 && <p className="palette__empty">Nada encontrado para “{query}”.</p>}
                {Object.entries(groups).map(([group, list]) => (
                  <div key={group}>
                    <p className="palette__group">{group}</p>
                    {list.map((it) => {
                      const i = filtered.indexOf(it)
                      const active = i === index
                      return (
                        <button
                          key={it.id}
                          className={`palette__item ${active ? 'is-active' : ''}`}
                          onPointerMove={() => setIndex(i)}
                          onClick={it.run}
                          style={{ ['--h' as string]: it.hue }}
                        >
                          {active && (
                            <motion.span
                              layoutId="palette-hl"
                              className="palette__hl"
                              transition={{ type: 'spring', stiffness: 600, damping: 40 }}
                            />
                          )}
                          <span className="palette__icon">
                            <it.icon size={16} />
                          </span>
                          <span className="palette__label">{it.label}</span>
                          {it.hint && <span className="palette__hint">{it.hint}</span>}
                          {active ? <CornerDownLeft size={14} className="palette__enter" /> : <ArrowUpRight size={14} className="palette__arrow" />}
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </Glass>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
