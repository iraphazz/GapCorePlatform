import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight, Globe2, LocateFixed, MapPin, Minus, MousePointer2, Plus, Search } from 'lucide-react'
import type { FeatureCollection } from 'geojson'
import { CityPanel } from './CityPanel'
import { loadLow } from './globe/geo'
import { cityShape, listCities, listStates, normalize, stateShape, stateShapes, toRegions, type Municipio, type UF } from './map/ibge'
import { useTheme } from '@/core/theme'
import { createWorldMap, type WorldMap } from './map/worldMap'
import './world.css'

/** ISO 3166 numeric code of Brazil, as used by the bundled country shapes. */
const BRAZIL = '076'

type Step =
  | { level: 'world' }
  | { level: 'country'; iso: string; name: string }
  | { level: 'state'; uf: UF }
  | { level: 'city'; uf: UF; city: Municipio }

const rise = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay: 0.05 * i, ease: [0.22, 1, 0.36, 1] as const },
})

const panelAnim = {
  initial: { opacity: 0, x: 16 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -16 },
  transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] as const },
}

const fmtCoord = ([lon, lat]: [number, number]) =>
  `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(2)}° ${lon >= 0 ? 'L' : 'O'}`

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

/** The map style is built once, so a theme change remounts the screen. */
export default function WorldView() {
  const theme = useTheme()
  return <WorldScreen key={theme} />
}

function WorldScreen() {
  const mapEl = useRef<HTMLDivElement>(null)
  const mapRef = useRef<WorldMap | null>(null)
  const [step, setStep] = useState<Step>({ level: 'world' })
  const [hover, setHover] = useState<string | null>(null)
  const [view, setView] = useState({ zoom: 1.6, center: [-52, -14] as [number, number] })
  const [states, setStates] = useState<UF[] | null>(null)
  const [cities, setCities] = useState<Municipio[] | null>(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // Latest handlers for the map callbacks (created once).
  const handlers = useRef({ country: (_c: { iso: string; name: string }) => {}, region: (_code: string) => {} })
  const onBusinessClick = useRef<(id: string) => void>(() => {})

  useEffect(() => {
    const map = createWorldMap(mapEl.current!, {
      onCountryClick: (c) => handlers.current.country(c),
      onRegionClick: (code) => handlers.current.region(code),
      onBusinessClick: (id) => onBusinessClick.current(id),
      onHover: setHover,
      onMove: (v) => setView({ zoom: Math.round(v.zoom * 10) / 10, center: v.center }),
    })
    mapRef.current = map
    return () => {
      // The panels clean up after this runs: they must find no map, not a dead one.
      mapRef.current = null
      map.destroy()
    }
  }, [])

  const fail = (err: unknown) => {
    console.error(err)
    setError('Não foi possível carregar os dados do IBGE. Verifique sua conexão e tente de novo.')
    setLoading(false)
  }

  /* ── Navigation ─────────────────────────────────────────────────────── */

  async function openWorld() {
    setStep({ level: 'world' })
    setError(null)
    setQuery('')
    const map = mapRef.current!
    map.setRegionMode(false)
    map.setRegions(EMPTY)
    map.setActiveCountry(null)
    map.home()
  }

  async function openCountry(iso: string, name: string) {
    setError(null)
    setQuery('')
    const map = mapRef.current!
    map.setActiveCountry(iso)
    const geo = await loadLow()
    const feature = geo.countries.find((f) => String(f.id) === iso)
    if (feature) map.flyToFeatures({ type: 'FeatureCollection', features: [feature] }, { maxZoom: 4.2 })

    if (iso !== BRAZIL) {
      map.setRegionMode(false)
      map.setRegions(EMPTY)
      setStep({ level: 'country', iso, name })
      return
    }

    setStep({ level: 'country', iso, name: 'Brasil' })
    setLoading(true)
    try {
      const [ufs, shapes] = await Promise.all([listStates(), stateShapes()])
      const byCode = new Map(ufs.map((u) => [String(u.id), u.nome]))
      setStates(ufs)
      map.setRegions(toRegions(shapes, (code) => byCode.get(code) ?? code))
      map.setRegionMode(true)
      setLoading(false)
    } catch (err) {
      fail(err)
    }
  }

  async function openState(uf: UF) {
    setError(null)
    setQuery('')
    setCities(null)
    setStep({ level: 'state', uf })
    setLoading(true)
    const map = mapRef.current!
    try {
      const [shapes, shape, list] = await Promise.all([stateShapes(), stateShape(uf.id), listCities(uf.id)])
      const names = new Map((states ?? (await listStates())).map((u) => [String(u.id), u.nome]))
      map.setRegions(toRegions(shapes, (code) => names.get(code) ?? code, String(uf.id)))
      map.flyToFeatures(shape, { maxZoom: 8 })
      setCities(list)
      setLoading(false)
    } catch (err) {
      fail(err)
    }
  }

  async function openCity(uf: UF, city: Municipio) {
    setError(null)
    setStep({ level: 'city', uf, city })
    const map = mapRef.current!
    try {
      const [state, shape] = await Promise.all([stateShape(uf.id), cityShape(city.id)])
      map.setRegions({
        type: 'FeatureCollection',
        features: [
          ...toRegions(state, () => uf.nome).features,
          ...toRegions(shape, () => city.nome, String(city.id)).features,
        ],
      })
      map.flyToFeatures(shape, { maxZoom: 13 })
    } catch (err) {
      fail(err)
    }
  }

  handlers.current.country = ({ iso, name }) => {
    if (step.level === 'world' || step.level === 'country' || iso !== BRAZIL) void openCountry(iso, name)
  }
  handlers.current.region = (code) => {
    // Inside Brazil the regions are states (or the state + city outline).
    const uf = states?.find((u) => String(u.id) === code)
    if (uf && !(step.level === 'state' && step.uf.id === uf.id) && !(step.level === 'city' && step.uf.id === uf.id)) void openState(uf)
  }

  /* ── Lists ──────────────────────────────────────────────────────────── */

  const q = normalize(query.trim())
  const filteredStates = useMemo(
    () => (states ?? []).filter((u) => !q || normalize(u.nome).includes(q) || u.sigla.toLowerCase() === q),
    [states, q],
  )
  const filteredCities = useMemo(() => {
    const list = (cities ?? []).filter((c) => !q || normalize(c.nome).includes(q))
    // Names starting with the query first.
    if (q) list.sort((a, b) => Number(!normalize(a.nome).startsWith(q)) - Number(!normalize(b.nome).startsWith(q)))
    return list.slice(0, 120)
  }, [cities, q])

  /* ── Render ─────────────────────────────────────────────────────────── */

  const crumbs: { label: string; go?: () => void }[] = [{ label: 'Mundo', go: step.level !== 'world' ? openWorld : undefined }]
  if (step.level === 'country') crumbs.push({ label: step.name })
  if (step.level === 'state' || step.level === 'city') {
    crumbs.push({ label: 'Brasil', go: () => openCountry(BRAZIL, 'Brasil') })
    crumbs.push({ label: step.uf.sigla, go: step.level === 'city' ? () => openState(step.uf) : undefined })
  }
  if (step.level === 'city') crumbs.push({ label: step.city.nome })

  const isBrazil = step.level === 'country' && step.iso === BRAZIL

  return (
    <div className="world">
      <motion.header className="world__head" {...rise(0)}>
        <div>
          <h1 className="world__title">
            GapCore <em>World</em>
          </h1>
          <p className="world__sub">Descubra empresas, conecte-se e encontre oportunidades em todo o mundo.</p>
        </div>
      </motion.header>

      <motion.section className="world__map" {...rise(1)}>
        <div ref={mapEl} className="world__canvas" aria-label="Mapa-múndi interativo. Arraste para girar, use a roda do mouse para aproximar ou afastar." />

        <aside className="world__panel">
          <nav className="world__crumbs" aria-label="Local">
            {crumbs.map((c, i) => (
              <span key={i} className="world__crumb">
                {i > 0 && <ChevronRight size={13} aria-hidden />}
                {c.go ? <button onClick={c.go}>{c.label}</button> : <strong>{c.label}</strong>}
              </span>
            ))}
          </nav>

          <AnimatePresence mode="wait">
            <motion.div key={step.level + (step.level === 'country' ? step.iso : '')} className="world__panel-body" {...panelAnim}>
              {step.level === 'world' && (
                <div className="world__intro">
                  <span className="world__intro-icon">
                    <Globe2 size={22} />
                  </span>
                  <h2>Onde você quer prospectar?</h2>
                  <p>Clique em um país no globo. No Brasil você escolhe o estado e a cidade e vê os comércios da região.</p>
                  <button className="glass-btn glass-btn--primary" onClick={() => openCountry(BRAZIL, 'Brasil')}>
                    <MapPin size={15} /> Começar pelo Brasil
                  </button>
                </div>
              )}

              {step.level === 'country' && !isBrazil && (
                <div className="world__intro">
                  <span className="world__intro-icon">
                    <Globe2 size={22} />
                  </span>
                  <h2>{step.name}</h2>
                  <p>A busca por estado e cidade está disponível só no Brasil por enquanto.</p>
                  <button className="glass-btn" onClick={() => openCountry(BRAZIL, 'Brasil')}>
                    Ir para o Brasil
                  </button>
                </div>
              )}

              {isBrazil && (
                <>
                  <h2 className="world__panel-title">Escolha o estado</h2>
                  <SearchBox value={query} onChange={setQuery} placeholder="Buscar estado…" />
                  <List loading={loading && !states} error={error} onRetry={() => openCountry(BRAZIL, 'Brasil')}>
                    {filteredStates.map((u) => (
                      <li key={u.id}>
                        <button className="world__item" onClick={() => openState(u)}>
                          <span className="world__badge">{u.sigla}</span>
                          <span className="world__item-text">
                            <strong>{u.nome}</strong>
                            <small>{u.regiao}</small>
                          </span>
                          <ChevronRight size={15} className="world__chev" />
                        </button>
                      </li>
                    ))}
                  </List>
                </>
              )}

              {step.level === 'state' && (
                <>
                  <h2 className="world__panel-title">
                    {step.uf.nome} <span className="world__muted">· escolha a cidade</span>
                  </h2>
                  <SearchBox value={query} onChange={setQuery} placeholder="Buscar cidade…" autoFocus />
                  {cities && (
                    <p className="world__count">
                      {q ? `${filteredCities.length}${filteredCities.length === 120 ? '+' : ''} resultados` : `${cities.length} municípios`}
                    </p>
                  )}
                  <List loading={loading} error={error} onRetry={() => openState(step.uf)}>
                    {filteredCities.map((c) => (
                      <li key={c.id}>
                        <button className="world__item" onClick={() => openCity(step.uf, c)}>
                          <span className="world__dot" />
                          <span className="world__item-text">
                            <strong>{c.nome}</strong>
                          </span>
                          <ChevronRight size={15} className="world__chev" />
                        </button>
                      </li>
                    ))}
                  </List>
                </>
              )}

              {step.level === 'city' && (
                <>
                  {error && <p className="world__error">{error}</p>}
                  <CityPanel key={step.city.id} uf={step.uf} city={step.city} mapRef={mapRef} onBusinessClickRef={onBusinessClick} />
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </aside>

        <div className="world__controls">
          <button className="glass-btn glass-btn--icon" onClick={() => mapRef.current?.zoomBy(1)} aria-label="Aproximar" title="Aproximar">
            <Plus size={17} />
          </button>
          <button className="glass-btn glass-btn--icon" onClick={() => mapRef.current?.zoomBy(-1)} aria-label="Afastar" title="Afastar">
            <Minus size={17} />
          </button>
          <button className="glass-btn glass-btn--icon" onClick={openWorld} aria-label="Voltar ao globo" title="Voltar ao globo">
            <LocateFixed size={16} />
          </button>
        </div>

        <div className="world__readout" aria-live="polite">
          {hover && <strong>{hover}</strong>}
          <span>{fmtCoord(view.center)}</span>
          <span className="world__zoom">z{view.zoom.toFixed(1)}</span>
        </div>

        <div className="world__hint">
          <MousePointer2 size={13} /> Arraste para girar · role para dar zoom · clique para escolher
        </div>
      </motion.section>
    </div>
  )
}

function SearchBox(props: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean }) {
  return (
    <label className="world__search">
      <Search size={15} aria-hidden />
      <input
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        placeholder={props.placeholder}
        autoFocus={props.autoFocus}
        aria-label={props.placeholder}
      />
    </label>
  )
}

function List(props: { loading: boolean; error: string | null; onRetry: () => void; children: ReactNode }) {
  if (props.error)
    return (
      <div className="world__error">
        <p>{props.error}</p>
        <button className="glass-btn" onClick={props.onRetry}>
          Tentar de novo
        </button>
      </div>
    )
  if (props.loading)
    return (
      <ul className="world__list" aria-busy>
        {Array.from({ length: 7 }, (_, i) => (
          <li key={i} className="world__skeleton" />
        ))}
      </ul>
    )
  return <ul className="world__list">{props.children}</ul>
}
