import type { FeatureCollection, Point } from 'geojson'
import { api, ApiError } from '@/core/api'

/**
 * Businesses of a city from OpenStreetMap, through our API.
 *
 * Public Overpass servers take 30 s or more, so the API fetches each city once
 * and keeps it for everyone (see `internal/world` in the backend). While a city
 * is being fetched for the first time it answers "loading" and we ask again.
 * Results are also kept per city for the session.
 */

/** Same cap as the API. */
const LIMIT = 2500
const POLL_MS = 1500
/** A little over what the API may take: two attempts of 75 s. */
const MAX_WAIT_MS = 170_000

export type CategoryId = 'food' | 'market' | 'fashion' | 'health' | 'auto' | 'home' | 'services' | 'leisure' | 'other'

export interface Category {
  id: CategoryId
  label: string
  /** Hue used for the map dot and the list icon. */
  hue: number
}

export const CATEGORIES: Category[] = [
  { id: 'food', label: 'Alimentação', hue: 24 },
  { id: 'market', label: 'Mercados', hue: 145 },
  { id: 'fashion', label: 'Moda', hue: 322 },
  { id: 'health', label: 'Saúde e beleza', hue: 350 },
  { id: 'auto', label: 'Automotivo', hue: 198 },
  { id: 'home', label: 'Casa e construção', hue: 42 },
  { id: 'services', label: 'Serviços', hue: 236 },
  { id: 'leisure', label: 'Hospedagem e lazer', hue: 176 },
  { id: 'other', label: 'Outros', hue: 270 },
]

export const categoryById = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, Category>

export interface Business {
  id: string
  name: string
  category: CategoryId
  /** Human label of the OSM kind ("Padaria", "Farmácia"…). */
  kind: string
  lon: number
  lat: number
  address?: string
  phone?: string
  website?: string
  instagram?: string
  hours?: string
  osmUrl: string
}

/* ── Classification ─────────────────────────────────────────────────────── */

const RULES: [CategoryId, string, string[]][] = [
  ['food', 'amenity', ['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'ice_cream', 'food_court', 'biergarten']],
  ['food', 'shop', ['bakery', 'confectionery', 'pastry', 'coffee', 'deli', 'beverages', 'alcohol', 'chocolate']],
  ['market', 'shop', ['supermarket', 'convenience', 'greengrocer', 'butcher', 'general', 'kiosk', 'frozen_food', 'seafood']],
  ['market', 'amenity', ['marketplace']],
  ['fashion', 'shop', ['clothes', 'shoes', 'jewelry', 'bag', 'boutique', 'fashion_accessories', 'watches', 'fabric', 'tailor']],
  ['health', 'amenity', ['pharmacy', 'clinic', 'dentist', 'doctors', 'veterinary']],
  ['health', 'shop', ['chemist', 'hairdresser', 'beauty', 'cosmetics', 'optician', 'perfumery', 'medical_supply', 'massage', 'tattoo']],
  ['auto', 'amenity', ['fuel', 'car_wash', 'car_rental', 'charging_station']],
  ['auto', 'shop', ['car', 'car_repair', 'car_parts', 'tyres', 'motorcycle', 'motorcycle_repair', 'bicycle']],
  ['home', 'shop', ['hardware', 'doityourself', 'furniture', 'paint', 'electrical', 'garden_centre', 'houseware', 'interior_decoration', 'bathroom_furnishing', 'kitchen', 'lighting', 'trade', 'glaziery', 'appliance']],
  ['services', 'amenity', ['bank', 'bureau_de_change', 'post_office', 'coworking_space', 'driving_school', 'language_school']],
  ['services', 'shop', ['laundry', 'dry_cleaning', 'mobile_phone', 'computer', 'electronics', 'copyshop', 'travel_agency', 'stationery', 'pet', 'florist', 'funeral_directors', 'insurance']],
  ['leisure', 'tourism', ['hotel', 'motel', 'hostel', 'guest_house']],
  ['leisure', 'leisure', ['fitness_centre', 'sports_centre', 'dance', 'bowling_alley']],
]

const KIND_PT: Record<string, string> = {
  restaurant: 'Restaurante', cafe: 'Café', fast_food: 'Lanchonete', bar: 'Bar', pub: 'Bar', ice_cream: 'Sorveteria',
  bakery: 'Padaria', confectionery: 'Doceria', pastry: 'Confeitaria', coffee: 'Cafeteria', deli: 'Empório', beverages: 'Bebidas',
  alcohol: 'Adega', chocolate: 'Chocolateria', supermarket: 'Supermercado', convenience: 'Conveniência', greengrocer: 'Hortifrúti',
  butcher: 'Açougue', general: 'Armazém', kiosk: 'Banca', marketplace: 'Feira / mercado', clothes: 'Roupas', shoes: 'Calçados',
  jewelry: 'Joalheria', bag: 'Bolsas', boutique: 'Boutique', optician: 'Ótica', pharmacy: 'Farmácia', chemist: 'Drogaria',
  clinic: 'Clínica', dentist: 'Dentista', doctors: 'Consultório', veterinary: 'Veterinário', hairdresser: 'Cabeleireiro',
  beauty: 'Salão de beleza', cosmetics: 'Cosméticos', perfumery: 'Perfumaria', tattoo: 'Estúdio de tatuagem', fuel: 'Posto de combustível',
  car_wash: 'Lava-rápido', car_rental: 'Locadora de veículos', car: 'Concessionária', car_repair: 'Oficina mecânica',
  car_parts: 'Autopeças', tyres: 'Borracharia / pneus', motorcycle: 'Motos', bicycle: 'Bicicletaria', hardware: 'Ferragens',
  doityourself: 'Material de construção', furniture: 'Móveis', paint: 'Tintas', electrical: 'Material elétrico',
  garden_centre: 'Jardinagem', houseware: 'Utilidades domésticas', bank: 'Banco', post_office: 'Correios',
  coworking_space: 'Coworking', driving_school: 'Autoescola', language_school: 'Escola de idiomas', laundry: 'Lavanderia',
  dry_cleaning: 'Lavanderia', mobile_phone: 'Celulares', computer: 'Informática', electronics: 'Eletrônicos',
  copyshop: 'Copiadora', travel_agency: 'Agência de viagens', stationery: 'Papelaria', pet: 'Pet shop', florist: 'Floricultura',
  hotel: 'Hotel', motel: 'Motel', hostel: 'Hostel', guest_house: 'Pousada', fitness_centre: 'Academia',
  sports_centre: 'Centro esportivo', office: 'Escritório', craft: 'Serviço especializado',
}

const humanize = (v: string) => (v.charAt(0).toUpperCase() + v.slice(1)).replace(/_/g, ' ')

function classify(tags: Record<string, string>): { category: CategoryId; kind: string } {
  for (const [category, key, values] of RULES) {
    const v = tags[key]
    if (v && values.includes(v)) return { category, kind: KIND_PT[v] ?? humanize(v) }
  }
  if (tags.office) return { category: 'services', kind: KIND_PT.office }
  if (tags.craft) return { category: 'services', kind: KIND_PT.craft }
  const v = tags.shop ?? tags.amenity ?? ''
  return { category: 'other', kind: KIND_PT[v] ?? (v && v !== 'yes' ? humanize(v) : 'Comércio') }
}

/* ── Loading ───────────────────────────────────────────────────────────── */

interface OverpassElement {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

function toBusiness(el: OverpassElement): Business | null {
  const tags = el.tags ?? {}
  const lat = el.lat ?? el.center?.lat
  const lon = el.lon ?? el.center?.lon
  if (lat === undefined || lon === undefined || !tags.name) return null
  const { category, kind } = classify(tags)
  const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(', ')
  const address = [street, tags['addr:suburb'] ?? tags['addr:neighbourhood']].filter(Boolean).join(' · ') || undefined
  const ig = tags['contact:instagram'] ?? tags.instagram
  return {
    id: `${el.type}/${el.id}`,
    name: tags.name,
    category,
    kind,
    lat,
    lon,
    address,
    phone: tags.phone ?? tags['contact:phone'] ?? tags['contact:mobile'] ?? tags['contact:whatsapp'],
    website: tags.website ?? tags['contact:website'],
    instagram: ig && !ig.startsWith('http') ? `https://instagram.com/${ig.replace(/^@/, '')}` : ig,
    hours: tags.opening_hours,
    osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
  }
}

const cache = new Map<number, Promise<Business[]>>()

export class OverpassBusyError extends Error {}

async function load(ibge: number): Promise<OverpassElement[]> {
  const giveUpAt = Date.now() + MAX_WAIT_MS
  for (;;) {
    try {
      const res = await api<{ status: 'ready' | 'loading'; elements?: OverpassElement[] }>(`/world/cities/${ibge}/businesses`)
      if (res.elements) return res.elements
    } catch (err) {
      if (err instanceof ApiError && err.code === 'overpass_busy') throw new OverpassBusyError(err.message)
      throw err
    }
    if (Date.now() > giveUpAt) throw new OverpassBusyError('Overpass took too long')
    await new Promise((r) => setTimeout(r, POLL_MS))
  }
}

/**
 * All named businesses of a municipality (IBGE code), up to `LIMIT`.
 * Not abortable on purpose: the request is shared through the cache, so a
 * caller that goes away just ignores the result.
 */
export function cityBusinesses(ibge: number): Promise<Business[]> {
  let p = cache.get(ibge)
  if (!p) {
    p = load(ibge).then((els) => {
      const seen = new Set<string>()
      const out: Business[] = []
      for (const el of els) {
        const b = toBusiness(el)
        if (b && !seen.has(b.id)) {
          seen.add(b.id)
          out.push(b)
        }
      }
      return out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    })
    p.catch(() => cache.delete(ibge))
    cache.set(ibge, p)
  }
  return p
}

export const BUSINESS_LIMIT = LIMIT

export function toGeoJSON(list: Business[]): FeatureCollection<Point, { id: string; name: string; category: CategoryId; hue: number }> {
  return {
    type: 'FeatureCollection',
    features: list.map((b) => ({
      type: 'Feature',
      id: b.id,
      geometry: { type: 'Point', coordinates: [b.lon, b.lat] },
      properties: { id: b.id, name: b.name, category: b.category, hue: categoryById[b.category].hue },
    })),
  }
}
