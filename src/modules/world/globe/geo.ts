import { feature, mesh } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import type { Feature, FeatureCollection, Geometry, MultiLineString } from 'geojson'
import isoNumeric from './iso-numeric.json'

/**
 * World geometry for the globe, from `world-atlas` (Natural Earth).
 *
 * Two resolutions: 1:110m loads with the module and is enough for the whole
 * globe; 1:50m (~750 KB) is fetched on demand once the user zooms in, so the
 * coastline stays crisp up close without weighing on the first paint.
 */
export interface CountryProps {
  name: string
}

export interface WorldGeo {
  countries: Feature<Geometry, CountryProps>[]
  /** Borders between countries (each shared edge drawn once). */
  borders: MultiLineString
  /** Outer coastlines. */
  coast: MultiLineString
}

type CountriesTopo = Topology<{ countries: GeometryCollection<CountryProps>; land: GeometryCollection }>

// Natural Earth names are in English; show them in Portuguese via the ISO code.
const ptNames = new Intl.DisplayNames(['pt-BR'], { type: 'region' })
const iso2 = isoNumeric as Record<string, string>

function localName(f: Feature<Geometry, CountryProps>) {
  const code = f.id !== undefined ? iso2[String(f.id)] : undefined
  try {
    return (code && ptNames.of(code)) || f.properties.name
  } catch {
    return f.properties.name
  }
}

function build(topo: CountriesTopo): WorldGeo {
  const fc = feature(topo, topo.objects.countries) as FeatureCollection<Geometry, CountryProps>
  for (const f of fc.features) f.properties = { ...f.properties, name: localName(f) }
  return {
    countries: fc.features,
    borders: mesh(topo, topo.objects.countries, (a, b) => a !== b),
    coast: mesh(topo, topo.objects.countries, (a, b) => a === b),
  }
}

let low: Promise<WorldGeo> | undefined
let high: Promise<WorldGeo> | undefined

export const loadLow = () =>
  (low ??= import('world-atlas/countries-110m.json').then((m) => build(m.default as unknown as CountriesTopo)))

export const loadHigh = () =>
  (high ??= import('world-atlas/countries-50m.json').then((m) => build(m.default as unknown as CountriesTopo)))
