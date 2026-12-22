import { useEffect, useMemo, useState, type MutableRefObject } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  AtSign,
  BedDouble,
  Briefcase,
  Car,
  Check,
  Clock,
  ExternalLink,
  Globe,
  Hammer,
  HeartPulse,
  LoaderCircle,
  MapPin,
  Phone,
  Plus,
  Shirt,
  ShoppingCart,
  Store,
  UserPlus,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react'
import { useAvailableModule } from '@/core/modules/access'
import { useShell } from '@/core/shell'
import { crm, type WorldAdded } from '@/modules/crm/api'
import { errMessage } from '@/modules/crm/ui'
import {
  BUSINESS_LIMIT,
  CATEGORIES,
  OverpassBusyError,
  categoryById,
  cityBusinesses,
  toGeoJSON,
  type Business,
  type CategoryId,
} from './map/businesses'
import { normalize, type Municipio, type UF } from './map/ibge'
import type { WorldMap } from './map/worldMap'

export const CATEGORY_ICON: Record<CategoryId, LucideIcon> = {
  food: UtensilsCrossed,
  market: ShoppingCart,
  fashion: Shirt,
  health: HeartPulse,
  auto: Car,
  home: Hammer,
  services: Briefcase,
  leisure: BedDouble,
  other: Store,
}

const LIST_MAX = 200

/** Glowing square icon in the category's hue. */
function BizIcon({ category, size = 36 }: { category: CategoryId; size?: number }) {
  const Icon = CATEGORY_ICON[category]
  return (
    <span className="biz-icon" style={{ ['--h' as string]: categoryById[category].hue, width: size, height: size }}>
      <Icon size={Math.round(size * 0.48)} strokeWidth={2} />
    </span>
  )
}

interface Props {
  uf: UF
  city: Municipio
  mapRef: MutableRefObject<WorldMap | null>
  /** Lets the map hand business clicks to this panel. */
  onBusinessClickRef: MutableRefObject<(id: string) => void>
}

export function CityPanel({ uf, city, mapRef, onBusinessClickRef }: Props) {
  const { toast, navigate } = useShell()
  const hasCrm = !!useAvailableModule('crm')
  const [added, setAdded] = useState<Map<string, WorldAdded>>(new Map())
  const [adding, setAdding] = useState<Set<string>>(new Set())
  const [items, setItems] = useState<Business[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [cats, setCats] = useState<Set<CategoryId>>(new Set())
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Business | null>(null)
  const [pinEl] = useState(() => {
    const el = document.createElement('div')
    el.className = 'biz-pin-host'
    return el
  })

  // Load the city's businesses.
  useEffect(() => {
    let gone = false
    setItems(null)
    setError(null)
    setSelected(null)
    cityBusinesses(city.id)
      .then((list) => !gone && setItems(list))
      .catch((err) => {
        if (gone) return
        console.error(err)
        setError(
          err instanceof OverpassBusyError
            ? 'O servidor do OpenStreetMap está ocupado agora. Espere alguns segundos e tente de novo.'
            : 'Não foi possível carregar os comércios. Verifique sua conexão e tente de novo.',
        )
      })
    return () => {
      gone = true
    }
  }, [city.id, attempt])

  // What this company already took to the CRM.
  useEffect(() => {
    if (!hasCrm) return
    let gone = false
    crm
      .worldAdded()
      .then((list) => !gone && setAdded(new Map(list.map((a) => [a.businessId, a]))))
      .catch((err) => console.error(err))
    return () => {
      gone = true
    }
  }, [hasCrm])

  const openInCrm = (a: WorldAdded) => navigate(a.dealId ? `crm/negociacao-${a.dealId}` : 'crm/organizations')

  async function addToCrm(b: Business) {
    setAdding((s) => new Set(s).add(b.id))
    try {
      const a = await crm.worldAdd({ id: b.id, name: b.name, kind: b.kind, phone: b.phone, website: b.website, address: b.address, city: city.nome, state: uf.sigla })
      setAdded((m) => new Map(m).set(b.id, a))
      toast(a.already ? `${b.name} já estava no CRM` : `${b.name} foi para o CRM`, {
        tone: 'success',
        icon: UserPlus,
        action: { label: 'Abrir', run: () => openInCrm(a) },
      })
    } catch (err) {
      toast(errMessage(err))
    } finally {
      setAdding((s) => {
        const next = new Set(s)
        next.delete(b.id)
        return next
      })
    }
  }

  const q = normalize(query.trim())
  const visible = useMemo(
    () =>
      (items ?? []).filter(
        (b) => (cats.size === 0 || cats.has(b.category)) && (!q || normalize(b.name).includes(q) || normalize(b.kind).includes(q)),
      ),
    [items, cats, q],
  )

  const counts = useMemo(() => {
    const c = {} as Record<CategoryId, number>
    for (const b of items ?? []) c[b.category] = (c[b.category] ?? 0) + 1
    return c
  }, [items])

  // Keep the map in sync with the filters.
  useEffect(() => {
    mapRef.current?.setBusinesses(toGeoJSON(visible))
  }, [visible, mapRef])

  // Clear the map when leaving the city.
  useEffect(() => () => mapRef.current?.setBusinesses({ type: 'FeatureCollection', features: [] }), [mapRef])

  function select(b: Business | null) {
    setSelected(b)
    mapRef.current?.selectBusiness(b, b ? pinEl : undefined)
  }

  onBusinessClickRef.current = (id) => {
    const b = items?.find((x) => x.id === id)
    if (b) select(b)
  }

  const toggle = (id: CategoryId) =>
    setCats((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <div className="world__city">
      {selected &&
        createPortal(
          <div className="biz-pin" style={{ ['--h' as string]: categoryById[selected.category].hue }}>
            <BizIcon category={selected.category} size={38} />
          </div>,
          pinEl,
        )}

      <AnimatePresence mode="wait" initial={false}>
        {selected ? (
          <motion.div key="detail" className="biz-detail" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }}>
            <button className="world__back" onClick={() => select(null)}>
              <ArrowLeft size={14} /> Comércios de {city.nome}
            </button>
            <div className="biz-detail__head">
              <BizIcon category={selected.category} size={52} />
              <div>
                <h2>{selected.name}</h2>
                <p>{selected.kind}</p>
              </div>
            </div>
            <ul className="biz-detail__facts">
              <li>
                <MapPin size={15} />
                <span>{selected.address ?? 'Endereço não informado no OpenStreetMap'}</span>
              </li>
              {selected.phone && (
                <li>
                  <Phone size={15} />
                  <a href={`tel:${selected.phone.replace(/[^\d+]/g, '')}`}>{selected.phone}</a>
                </li>
              )}
              {selected.website && (
                <li>
                  <Globe size={15} />
                  <a href={selected.website} target="_blank" rel="noreferrer">
                    {selected.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
                  </a>
                </li>
              )}
              {selected.instagram && (
                <li>
                  <AtSign size={15} />
                  <a href={selected.instagram} target="_blank" rel="noreferrer">
                    Instagram
                  </a>
                </li>
              )}
              {selected.hours && (
                <li>
                  <Clock size={15} />
                  <span>{selected.hours}</span>
                </li>
              )}
            </ul>
            <div className="biz-detail__actions">
              {hasCrm &&
                (added.has(selected.id) ? (
                  <button className="glass-btn glass-btn--primary" onClick={() => openInCrm(added.get(selected.id)!)}>
                    <Check size={15} /> Já no CRM · Abrir
                  </button>
                ) : (
                  <button className="glass-btn glass-btn--primary" disabled={adding.has(selected.id)} onClick={() => addToCrm(selected)}>
                    {adding.has(selected.id) ? <LoaderCircle size={15} className="spin" /> : <UserPlus size={15} />} Adicionar ao CRM
                  </button>
                ))}
              <a className="glass-btn" href={selected.osmUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={14} /> Ver no OSM
              </a>
            </div>
          </motion.div>
        ) : (
          <motion.div key="list" className="biz-list-wrap" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }}>
            <h2 className="world__panel-title">
              {city.nome} <span className="world__muted">· {uf.sigla}</span>
            </h2>

            {error ? (
              <div className="world__error">
                <p>{error}</p>
                <button className="glass-btn" onClick={() => setAttempt((n) => n + 1)}>
                  Tentar de novo
                </button>
              </div>
            ) : !items ? (
              <div className="biz-loading">
                <LoaderCircle size={16} className="spin" />
                <span>
                  Buscando comércios no OpenStreetMap…
                  <small>A primeira busca de uma cidade pode levar alguns minutos. Depois fica instantânea, para toda a equipe.</small>
                </span>
              </div>
            ) : (
              <>
                <label className="world__search">
                  <Store size={15} aria-hidden />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar comércio ou tipo…" aria-label="Buscar comércio" />
                </label>

                <div className="biz-chips" role="group" aria-label="Filtrar por tipo">
                  {CATEGORIES.filter((c) => counts[c.id]).map((c) => {
                    const Icon = CATEGORY_ICON[c.id]
                    return (
                      <button
                        key={c.id}
                        className={`biz-chip ${cats.has(c.id) ? 'is-on' : ''}`}
                        style={{ ['--h' as string]: c.hue }}
                        aria-pressed={cats.has(c.id)}
                        onClick={() => toggle(c.id)}
                      >
                        <Icon size={13} /> {c.label} <small>{counts[c.id]}</small>
                      </button>
                    )
                  })}
                </div>

                <p className="world__count">
                  {visible.length} {visible.length === 1 ? 'comércio' : 'comércios'}
                  {items.length >= BUSINESS_LIMIT && ' (mostrando os primeiros encontrados)'}
                </p>

                {items.length === 0 ? (
                  <p className="world__muted">Nenhum comércio com nome cadastrado no OpenStreetMap nesta cidade ainda.</p>
                ) : (
                  <ul className="world__list">
                    {visible.slice(0, LIST_MAX).map((b) => (
                      <li key={b.id} className="biz-row">
                        <button className="world__item" onClick={() => select(b)}>
                          <BizIcon category={b.category} />
                          <span className="world__item-text">
                            <strong>{b.name}</strong>
                            <small>
                              {b.kind}
                              {b.address ? ` · ${b.address}` : ''}
                            </small>
                          </span>
                        </button>
                        {hasCrm &&
                          (added.has(b.id) ? (
                            <button className="biz-add is-done" aria-label={`Abrir ${b.name} no CRM`} title="Já no CRM · Abrir" onClick={() => openInCrm(added.get(b.id)!)}>
                              <Check size={15} />
                            </button>
                          ) : (
                            <button className="biz-add" aria-label={`Adicionar ${b.name} ao CRM`} title="Adicionar ao CRM" disabled={adding.has(b.id)} onClick={() => addToCrm(b)}>
                              {adding.has(b.id) ? <LoaderCircle size={15} className="spin" /> : <Plus size={15} />}
                            </button>
                          ))}
                      </li>
                    ))}
                    {visible.length > LIST_MAX && (
                      <li className="world__count biz-more">Mais {visible.length - LIST_MAX} no mapa. Use a busca ou os filtros para achar.</li>
                    )}
                  </ul>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
