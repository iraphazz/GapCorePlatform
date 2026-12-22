import { Map as MapLibreMap, Marker, setWorkerUrl, type GeoJSONSource, type LngLatBoundsLike, type MapGeoJSONFeature, type MapMouseEvent } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// Ship MapLibre's web worker as its own asset (its default lookup via
// import.meta.url breaks once Vite pre-bundles the library).
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { FeatureCollection, Geometry } from 'geojson'
import { loadHigh, loadLow, type WorldGeo } from '../globe/geo'
import { bounds } from './ibge'
import { getTheme } from '@/core/theme'
import { buildStyle } from './style'

/**
 * The World map: a MapLibre globe that goes from space down to the street.
 *
 *  - hold the left button and drag → spin the globe (rotation/pitch are off,
 *    so north stays up)
 *  - wheel / pinch → zoom toward the cursor
 *  - countries and (once Brazil is open) states react to hover and click
 *
 * React drives it through the small API returned by `createWorldMap`.
 */

export interface WorldMapEvents {
  onCountryClick?: (c: { iso: string; name: string }) => void
  onRegionClick?: (code: string) => void
  onBusinessClick?: (id: string) => void
  onHover?: (name: string | null) => void
  onMove?: (v: { zoom: number; center: [number, number] }) => void
}

export interface WorldMap {
  /** Shows region outlines (IBGE). Pass an empty collection to clear. */
  setRegions: (fc: FeatureCollection) => void
  /** Hover/click on regions instead of countries. */
  setRegionMode: (on: boolean) => void
  setActiveCountry: (iso: string | null) => void
  setBusinesses: (fc: FeatureCollection) => void
  /** Highlights a business and shows `pin` (a DOM element) above it. */
  selectBusiness: (b: { id: string; lon: number; lat: number } | null, pin?: HTMLElement) => void
  flyToBounds: (b: LngLatBoundsLike, opts?: { maxZoom?: number }) => void
  flyToFeatures: (fc: FeatureCollection, opts?: { maxZoom?: number }) => void
  home: () => void
  zoomBy: (delta: number) => void
  destroy: () => void
}

const HOME = { center: [-52, -14] as [number, number], zoom: 1.6 }
const COUNTRY_ZOOM_MAX = 4.5
const SPIN_DEG_PER_SEC = 3
const IDLE_BEFORE_SPIN = 6000

setWorkerUrl(workerUrl)

export function createWorldMap(container: HTMLElement, events: WorldMapEvents = {}): WorldMap {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const map = new MapLibreMap({
    container,
    style: buildStyle(getTheme()),
    center: HOME.center,
    zoom: HOME.zoom,
    minZoom: 0.6,
    maxZoom: 19,
    maxPitch: 0,
    dragRotate: false,
    pitchWithRotate: false,
    attributionControl: { compact: true },
    renderWorldCopies: false,
  })
  map.touchZoomRotate.disableRotation()
  const syncPadding = () => map.setPadding({ top: 0, bottom: 0, left: 0, right: panelRight() })
  map.once('load', syncPadding)
  map.on('resize', syncPadding)

  // Purple atmosphere behind the (transparent) globe, sized to it on every move.
  const halo = document.createElement('div')
  halo.className = 'world__halo'
  container.prepend(halo)
  function placeHalo() {
    const c = map.getCenter()
    // A point 80° away (towards the equator, so it always exists) sits
    // sin(80°) of a radius from the center on screen, right by the limb.
    const lat = c.lat > 0 ? c.lat - 80 : c.lat + 80
    const a = map.project(c)
    const b = map.project([c.lng, lat])
    const r = Math.hypot(a.x - b.x, a.y - b.y) / Math.sin((80 * Math.PI) / 180)
    const z = map.getZoom()
    halo.style.transform = `translate(${a.x}px, ${a.y}px)`
    halo.style.setProperty('--r', `${r}px`)
    halo.style.opacity = String(Math.max(0, Math.min(1, (5 - z) / 2)))
  }
  map.on('move', placeHalo)
  map.on('resize', placeHalo)
  map.once('load', placeHalo)
  map.keyboard.disableRotation()

  let regionMode = false
  let hoverCountry: string | number | null = null
  let hoverRegion: string | number | null = null
  let hoverBiz: string | number | null = null
  let selectedBiz: string | null = null
  let marker: Marker | null = null
  let activeCountry: string | null = null
  let lastInteraction = performance.now()
  let spinRaf = 0
  let destroyed = false

  /* ── Countries (bundled) ─────────────────────────────────────────────── */

  const toCountries = (g: WorldGeo): FeatureCollection<Geometry, { iso: string; name: string }> => ({
    type: 'FeatureCollection',
    features: g.countries.map((f) => ({
      type: 'Feature',
      geometry: unwrapAntimeridian(f.geometry),
      properties: { iso: String(f.id ?? f.properties.name), name: f.properties.name },
    })),
  })

  let loaded = false
  map.on('load', async () => {
    loaded = true
    const low = await loadLow()
    if (destroyed) return
    ;(map.getSource('countries') as GeoJSONSource).setData(toCountries(low))
    // Sharper coasts once the rest has settled.
    const high = await loadHigh()
    if (destroyed) return
    ;(map.getSource('countries') as GeoJSONSource).setData(toCountries(high))
    if (activeCountry) map.setFeatureState({ source: 'countries', id: activeCountry }, { active: true })
  })

  /* ── Hover / click ───────────────────────────────────────────────────── */

  type Src = 'countries' | 'regions' | 'businesses'

  function setHover(source: Src, next: string | number | null) {
    const prev = source === 'countries' ? hoverCountry : source === 'regions' ? hoverRegion : hoverBiz
    if (prev === next) return
    if (prev !== null) map.setFeatureState({ source, id: prev }, { hover: false })
    if (next !== null) map.setFeatureState({ source, id: next }, { hover: true })
    if (source === 'countries') hoverCountry = next
    else if (source === 'regions') hoverRegion = next
    else hoverBiz = next
  }

  function pick(e: MapMouseEvent): { source: Src | 'cluster'; feature: MapGeoJSONFeature } | null {
    const [biz] = map.queryRenderedFeatures(e.point, { layers: ['biz-dot', 'biz-cluster'] })
    if (biz) return { source: biz.properties.cluster ? 'cluster' : 'businesses', feature: biz }
    if (regionMode) {
      const [f] = map.queryRenderedFeatures(e.point, { layers: ['region-fill'] })
      if (f) return { source: 'regions', feature: f }
    }
    if (map.getZoom() < COUNTRY_ZOOM_MAX || !regionMode) {
      const [f] = map.queryRenderedFeatures(e.point, { layers: ['country-fill'] })
      if (f) return { source: 'countries', feature: f }
    }
    return null
  }

  map.on('mousemove', (e) => {
    const hit = pick(e)
    setHover('countries', hit?.source === 'countries' ? (hit.feature.id ?? null) : null)
    setHover('regions', hit?.source === 'regions' ? (hit.feature.id ?? null) : null)
    setHover('businesses', hit?.source === 'businesses' ? (hit.feature.id ?? null) : null)
    map.getCanvas().style.cursor = hit ? 'pointer' : ''
    const name = hit?.source === 'cluster' ? `${hit.feature.properties.point_count} comércios` : hit?.feature.properties.name
    events.onHover?.(name ? String(name) : null)
  })

  container.addEventListener('mouseleave', () => {
    setHover('countries', null)
    setHover('regions', null)
    setHover('businesses', null)
    events.onHover?.(null)
  })

  map.on('click', (e) => {
    const hit = pick(e)
    if (!hit) return
    if (hit.source === 'cluster') {
      const src = map.getSource('businesses') as GeoJSONSource
      const geom = hit.feature.geometry as unknown as { coordinates: [number, number] }
      void src.getClusterExpansionZoom(hit.feature.properties.cluster_id as number).then((zoom) =>
        map.easeTo({ center: geom.coordinates, zoom: zoom + 0.5, duration: 600 }),
      )
      return
    }
    if (hit.source === 'businesses') events.onBusinessClick?.(String(hit.feature.properties.id))
    else if (hit.source === 'regions') events.onRegionClick?.(String(hit.feature.properties.code))
    else events.onCountryClick?.({ iso: String(hit.feature.properties.iso), name: String(hit.feature.properties.name) })
  })

  map.on('move', () => {
    const c = map.getCenter()
    events.onMove?.({ zoom: map.getZoom(), center: [c.lng, c.lat] })
  })

  // Any user gesture pauses the idle spin.
  const touch = () => (lastInteraction = performance.now())
  for (const t of ['mousedown', 'touchstart', 'wheel', 'keydown'] as const) container.addEventListener(t, touch, { passive: true })

  /* ── Idle spin ───────────────────────────────────────────────────────── */

  let lastFrame = performance.now()
  function spin(now: number) {
    spinRaf = requestAnimationFrame(spin)
    const dt = Math.min(64, now - lastFrame) / 1000
    lastFrame = now
    if (
      reduceMotion ||
      document.hidden ||
      activeCountry ||
      map.isMoving() ||
      map.getZoom() > 2.5 ||
      now - lastInteraction < IDLE_BEFORE_SPIN
    )
      return
    const c = map.getCenter()
    map.setCenter([c.lng + SPIN_DEG_PER_SEC * dt, c.lat])
  }
  spinRaf = requestAnimationFrame(spin)

  /* ── API ─────────────────────────────────────────────────────────────── */

  /** Room taken by the side panel on wide screens, so the globe centers in what's left. */
  const panelRight = () => {
    if (container.clientWidth <= 760) return 0
    const panel = container.parentElement?.querySelector<HTMLElement>('.world__panel')
    return panel ? panel.offsetWidth + 16 : 0
  }
  const padding = () => {
    const right = panelRight()
    // fitBounds padding is added on top of the map's own (panel) padding.
    return right ? 60 : 40
  }

  const api: WorldMap = {
    setRegions(fc) {
      if (destroyed) return
      setHover('regions', null)
      const apply = () => (map.getSource('regions') as GeoJSONSource).setData(fc)
      // Not isStyleLoaded(): it stays false while any tile is still loading.
      if (loaded) apply()
      else map.once('load', apply)
    },
    setRegionMode(on) {
      regionMode = on
    },
    setActiveCountry(iso) {
      if (destroyed) return
      if (activeCountry) map.setFeatureState({ source: 'countries', id: activeCountry }, { active: false })
      activeCountry = iso
      if (iso && map.getSource('countries')) map.setFeatureState({ source: 'countries', id: iso }, { active: true })
    },
    setBusinesses(fc) {
      if (destroyed) return
      setHover('businesses', null)
      api.selectBusiness(null)
      const apply = () => (map.getSource('businesses') as GeoJSONSource).setData(fc)
      if (loaded) apply()
      else map.once('load', apply)
    },
    selectBusiness(b, pin) {
      if (destroyed) return
      if (selectedBiz) map.setFeatureState({ source: 'businesses', id: selectedBiz }, { selected: false })
      marker?.remove()
      marker = null
      selectedBiz = b?.id ?? null
      if (!b) return
      map.setFeatureState({ source: 'businesses', id: b.id }, { selected: true })
      if (pin) marker = new Marker({ element: pin, anchor: 'bottom' }).setLngLat([b.lon, b.lat]).addTo(map)
      touch()
      map.easeTo({ center: [b.lon, b.lat], zoom: Math.max(map.getZoom(), 16), duration: reduceMotion ? 0 : 900, padding: padding() })
    },
    flyToBounds(b, opts) {
      touch()
      map.fitBounds(b, { padding: padding(), maxZoom: opts?.maxZoom ?? 12, duration: reduceMotion ? 0 : 1800, essential: true })
    },
    flyToFeatures(fc, opts) {
      api.flyToBounds(bounds(fc), opts)
    },
    home() {
      touch()
      map.flyTo({ ...HOME, duration: reduceMotion ? 0 : 1600, essential: true })
    },
    zoomBy(delta) {
      touch()
      map.easeTo({ zoom: map.getZoom() + delta, duration: 350 })
    },
    destroy() {
      destroyed = true
      cancelAnimationFrame(spinRaf)
      marker?.remove()
      halo.remove()
      map.remove()
    },
  }
  return api
}

/**
 * Natural Earth rings that cross the 180° meridian (Fiji, Russia, …) jump
 * from 180 to -180, which a planar renderer draws as a line around the whole
 * globe. Keeping each step under 180° (longitudes beyond ±180 are fine for
 * MapLibre) draws them in one piece. Rings around a pole (Antarctica) are
 * left alone.
 */
function unwrapAntimeridian(g: Geometry): Geometry {
  const ring = (r: number[][]) => {
    let shift = 0
    const out = r.map((p, i) => {
      if (i > 0) {
        const d = p[0] + shift - (r[i - 1][0] + prevShift)
        if (d > 180) shift -= 360
        else if (d < -180) shift += 360
      }
      prevShift = shift
      return [p[0] + shift, p[1]]
    })
    // A ring that doesn't close in longitude goes around a pole: keep it as is.
    return Math.abs(out[0][0] - out[out.length - 1][0]) > 1 ? r : out
  }
  let prevShift = 0
  const poly = (rings: number[][][]) => rings.map((r) => ((prevShift = 0), ring(r)))
  if (g.type === 'Polygon') return { ...g, coordinates: poly(g.coordinates) }
  if (g.type === 'MultiPolygon') return { ...g, coordinates: g.coordinates.map(poly) }
  return g
}
