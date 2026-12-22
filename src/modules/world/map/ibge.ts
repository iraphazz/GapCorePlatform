import type { Feature, FeatureCollection, Geometry } from 'geojson'

/**
 * Brazilian states and municipalities from the IBGE public API
 * (servicodados.ibge.gov.br) — free, no key, CORS-enabled.
 *
 *  - lists:   /api/v1/localidades/estados, /estados/{UF}/municipios
 *  - shapes:  /api/v3/malhas/... as GeoJSON, `codarea` = IBGE code
 *
 * Responses are cached for the session (they never change in practice).
 */
const BASE = 'https://servicodados.ibge.gov.br/api'

export interface UF {
  id: number
  sigla: string
  nome: string
  regiao: string
}

export interface Municipio {
  id: number
  nome: string
}

export interface RegionProps {
  code: string
  name: string
  selected?: boolean
}

const cache = new Map<string, Promise<unknown>>()

function get<T>(path: string): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined
  if (!p) {
    p = fetch(BASE + path).then((r) => {
      if (!r.ok) throw new Error(`IBGE ${r.status}`)
      return r.json() as Promise<T>
    })
    p.catch(() => cache.delete(path))
    cache.set(path, p)
  }
  return p
}

export async function listStates(): Promise<UF[]> {
  const raw = await get<{ id: number; sigla: string; nome: string; regiao: { nome: string } }[]>(
    '/v1/localidades/estados?orderBy=nome',
  )
  return raw.map((u) => ({ id: u.id, sigla: u.sigla, nome: u.nome, regiao: u.regiao.nome }))
}

export async function listCities(uf: number): Promise<Municipio[]> {
  const raw = await get<{ id: number; nome: string }[]>(`/v1/localidades/estados/${uf}/municipios?orderBy=nome`)
  return raw.map((m) => ({ id: m.id, nome: m.nome }))
}

type Malha = FeatureCollection<Geometry, { codarea: string }>
const GEOJSON = 'formato=application/vnd.geo+json'

/** All 27 state outlines in one request (for hover / click on the map). */
export function stateShapes() {
  return get<Malha>(`/v3/malhas/paises/BR?${GEOJSON}&intrarregiao=UF&qualidade=minima`)
}

export function stateShape(uf: number) {
  return get<Malha>(`/v3/malhas/estados/${uf}?${GEOJSON}&qualidade=intermediaria`)
}

export function cityShape(id: number) {
  return get<Malha>(`/v3/malhas/municipios/${id}?${GEOJSON}&qualidade=intermediaria`)
}

/** Tags IBGE features with our `code` / `name` props for the `regions` source. */
export function toRegions(
  fc: Malha,
  name: (code: string) => string,
  selected?: string,
): FeatureCollection<Geometry, RegionProps> {
  return {
    type: 'FeatureCollection',
    features: fc.features.map(
      (f): Feature<Geometry, RegionProps> => ({
        type: 'Feature',
        geometry: f.geometry,
        properties: { code: f.properties.codarea, name: name(f.properties.codarea), selected: f.properties.codarea === selected },
      }),
    ),
  }
}

/** [[west, south], [east, north]] of a feature collection. */
export function bounds(fc: FeatureCollection): [[number, number], [number, number]] {
  let w = 180, s = 90, e = -180, n = -90
  const visit = (c: unknown): void => {
    if (typeof (c as number[])[0] === 'number') {
      const [x, y] = c as number[]
      if (x < w) w = x
      if (x > e) e = x
      if (y < s) s = y
      if (y > n) n = y
    } else (c as unknown[]).forEach(visit)
  }
  for (const f of fc.features) if (f.geometry && 'coordinates' in f.geometry) visit(f.geometry.coordinates)
  return [[w, s], [e, n]]
}

/** Accent/case-insensitive match for the city search. */
export const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
