import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl'
import type { Theme } from '@/core/theme'

/**
 * GapCore World map style: purple on black, from the whole globe down to the
 * street.
 *
 * Two layers of data:
 *  - `countries` — Natural Earth shapes shipped with the app (world-atlas).
 *    They draw the globe at once, with no network, and carry the hover /
 *    click state of each country.
 *  - `omt` — OpenFreeMap vector tiles (OpenStreetMap, free, no key). They add
 *    detailed coasts, roads, buildings and labels as you zoom in.
 *
 * Plus `regions` (state / city outlines from IBGE), filled at runtime.
 */

export const TILES_URL = 'https://tiles.openfreemap.org/planet'
const GLYPHS = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf'
const FONT = ['Noto Sans Regular']
const FONT_BOLD = ['Noto Sans Bold']

const NIGHT = {
  ocean: 'hsl(264, 62%, 6%)',
  land: 'hsl(266, 46%, 17%)',
  landHover: 'hsl(270, 60%, 27%)',
  landActive: 'hsl(270, 55%, 24%)',
  coast: 'hsl(274, 100%, 80%)',
  border: 'hsl(270, 85%, 72%)',
  water: 'hsl(262, 60%, 7%)',
  park: 'hsl(268, 40%, 14%)',
  building: 'hsl(266, 34%, 22%)',
  roadMinor: 'hsl(266, 30%, 28%)',
  roadMajor: 'hsl(272, 60%, 46%)',
  roadMotorway: 'hsl(282, 90%, 62%)',
  label: 'hsl(265, 40%, 88%)',
  labelDim: 'hsl(265, 25%, 66%)',
  halo: 'hsl(266, 60%, 5%)',
  region: 'hsl(286, 100%, 70%)',
  buildingEdge: 'hsl(268, 40%, 30%)',
  cluster: 'hsl(272, 80%, 45%)',
  clusterEdge: 'hsl(280, 100%, 82%)',
}

const SUNRISE: typeof NIGHT = {
  ocean: 'hsl(30, 30%, 97%)',
  land: 'hsl(26, 90%, 84%)',
  landHover: 'hsl(23, 100%, 72%)',
  landActive: 'hsl(22, 100%, 66%)',
  coast: 'hsl(20, 100%, 52%)',
  border: 'hsl(22, 100%, 52%)',
  water: 'hsl(30, 30%, 95%)',
  park: 'hsl(32, 70%, 88%)',
  building: 'hsl(24, 70%, 78%)',
  roadMinor: 'hsl(26, 60%, 74%)',
  roadMajor: 'hsl(22, 100%, 60%)',
  roadMotorway: 'hsl(14, 100%, 52%)',
  label: 'hsl(18, 60%, 20%)',
  labelDim: 'hsl(18, 30%, 36%)',
  halo: 'hsl(30, 40%, 98%)',
  region: 'hsl(16, 100%, 50%)',
  buildingEdge: 'hsl(24, 70%, 62%)',
  cluster: 'hsl(20, 100%, 50%)',
  clusterEdge: 'hsl(28, 100%, 88%)',
}

const PALETTES: Record<Theme, typeof NIGHT> = { night: NIGHT, sunrise: SUNRISE }

/** Colors of the style being built (set by `buildStyle`). */
let C = NIGHT

/** Each business dot takes its category hue (see `businesses.ts`). */
const BIZ_COLOR: ExpressionSpecification = ['to-color', ['concat', 'hsl(', ['to-string', ['get', 'hue']], ', 90%, 62%)']]

/** Fades a property in between two zooms. */
const fadeIn = (z0: number, z1: number, to = 1): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], z0, 0, z1, to]
const fadeOut = (z0: number, z1: number, from = 1): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], z0, from, z1, 0]

export function buildStyle(theme: Theme = 'night'): StyleSpecification {
  C = PALETTES[theme]
  return {
    version: 8,
    projection: { type: 'globe' },
    glyphs: GLYPHS,
    // MapLibre's own atmosphere is blue-white; the purple halo is drawn
    // behind the canvas instead (see `.world__halo`).
    sky: { 'atmosphere-blend': 0 },
    sources: {
      countries: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, promoteId: 'iso' },
      regions: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, promoteId: 'code' },
      businesses: {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
        promoteId: 'id',
        cluster: true,
        clusterRadius: 44,
        clusterMaxZoom: 15,
      },
      omt: { type: 'vector', url: TILES_URL, attribution: '© OpenStreetMap · OpenFreeMap' },
    },
    layers: [
      { id: 'ocean', type: 'background', paint: { 'background-color': C.ocean } },

      // Whole-globe land from the bundled shapes
      {
        id: 'country-fill',
        type: 'fill',
        source: 'countries',
        paint: {
          'fill-color': [
            'case',
            ['boolean', ['feature-state', 'active'], false],
            C.landActive,
            ['boolean', ['feature-state', 'hover'], false],
            C.landHover,
            C.land,
          ],
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, 1, 9, 0.55],
        },
      },

      // Detailed map from the tiles
      { id: 'landcover', type: 'fill', source: 'omt', 'source-layer': 'landcover', paint: { 'fill-color': C.park, 'fill-opacity': fadeIn(6, 9, 0.6) } },
      {
        id: 'park',
        type: 'fill',
        source: 'omt',
        'source-layer': 'park',
        paint: { 'fill-color': C.park, 'fill-opacity': fadeIn(8, 11, 0.8) },
      },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': C.water } },
      {
        id: 'waterway',
        type: 'line',
        source: 'omt',
        'source-layer': 'waterway',
        minzoom: 8,
        paint: { 'line-color': C.water, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 14, 2] },
      },
      {
        id: 'building',
        type: 'fill',
        source: 'omt',
        'source-layer': 'building',
        minzoom: 13,
        paint: { 'fill-color': C.building, 'fill-opacity': fadeIn(13, 15, 0.9), 'fill-outline-color': C.buildingEdge },
      },
      {
        id: 'road-minor',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        minzoom: 11,
        filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'street', 'path', 'track']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': C.roadMinor, 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 11, 0.4, 18, 10] },
      },
      {
        id: 'road-major',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        minzoom: 6,
        filter: ['in', ['get', 'class'], ['literal', ['primary', 'secondary', 'tertiary', 'trunk']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': C.roadMajor,
          'line-opacity': fadeIn(6, 8, 0.9),
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 6, 0.4, 18, 16],
        },
      },
      {
        id: 'road-motorway',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        minzoom: 5,
        filter: ['==', ['get', 'class'], 'motorway'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': C.roadMotorway,
          'line-opacity': fadeIn(5, 7, 0.9),
          'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 5, 0.5, 18, 20],
          'line-blur': 0.5,
        },
      },

      // Country edges from the bundled shapes (the tiles take over up close)
      {
        id: 'country-glow',
        type: 'line',
        source: 'countries',
        paint: { 'line-color': C.coast, 'line-width': 3.5, 'line-blur': 3, 'line-opacity': fadeOut(4, 7, 0.28) },
      },
      {
        id: 'country-line',
        type: 'line',
        source: 'countries',
        paint: {
          'line-color': ['case', ['boolean', ['feature-state', 'hover'], false], C.coast, C.border],
          'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 1.4, 0.6],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 0, 0.7, 6, 0.5, 9, 0.25],
        },
      },
      {
        id: 'boundary-state',
        type: 'line',
        source: 'omt',
        'source-layer': 'boundary',
        minzoom: 4,
        filter: ['==', ['get', 'admin_level'], 4],
        paint: { 'line-color': C.border, 'line-opacity': fadeIn(4, 6, 0.35), 'line-width': 0.6, 'line-dasharray': [3, 2] },
      },

      // Selected state / city outline
      {
        id: 'region-fill',
        type: 'fill',
        source: 'regions',
        paint: {
          'fill-color': C.region,
          'fill-opacity': [
            'case',
            ['==', ['get', 'selected'], true],
            0.08,
            ['boolean', ['feature-state', 'hover'], false],
            0.16,
            0.02,
          ],
        },
      },
      {
        id: 'region-glow',
        type: 'line',
        source: 'regions',
        filter: ['==', ['get', 'selected'], true],
        paint: { 'line-color': C.region, 'line-width': 8, 'line-blur': 6, 'line-opacity': 0.5 },
      },
      {
        id: 'region-line',
        type: 'line',
        source: 'regions',
        paint: {
          'line-color': C.region,
          'line-width': ['case', ['==', ['get', 'selected'], true], 2, 0.8],
          'line-opacity': ['case', ['==', ['get', 'selected'], true], 1, 0.55],
        },
      },

      // Labels
      {
        id: 'road-label',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'transportation_name',
        minzoom: 13,
        layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 11 },
        paint: { 'text-color': C.labelDim, 'text-halo-color': C.halo, 'text-halo-width': 1.4 },
      },
      {
        id: 'place-label',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        minzoom: 5,
        filter: ['in', ['get', 'class'], ['literal', ['city', 'town', 'suburb', 'neighbourhood']]],
        layout: {
          'text-field': ['coalesce', ['get', 'name:pt'], ['get', 'name']],
          'text-font': ['match', ['get', 'class'], 'city', ['literal', FONT_BOLD], ['literal', FONT]],
          'text-size': ['match', ['get', 'class'], 'city', 14, 'town', 12, 11],
        },
        paint: { 'text-color': C.label, 'text-halo-color': C.halo, 'text-halo-width': 1.6 },
      },

      // Businesses (OpenStreetMap): glowing clusters, then one dot per business
      {
        id: 'biz-cluster-glow',
        type: 'circle',
        source: 'businesses',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': C.region,
          'circle-opacity': 0.25,
          'circle-blur': 0.8,
          'circle-radius': ['step', ['get', 'point_count'], 26, 25, 32, 100, 40, 500, 50],
        },
      },
      {
        id: 'biz-cluster',
        type: 'circle',
        source: 'businesses',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': C.cluster,
          'circle-stroke-color': C.clusterEdge,
          'circle-stroke-width': 1.5,
          'circle-radius': ['step', ['get', 'point_count'], 15, 25, 19, 100, 24, 500, 30],
        },
      },
      {
        id: 'biz-cluster-count',
        type: 'symbol',
        source: 'businesses',
        filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': FONT_BOLD, 'text-size': 12, 'text-allow-overlap': true },
        paint: { 'text-color': '#fff' },
      },
      {
        id: 'biz-glow',
        type: 'circle',
        source: 'businesses',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': BIZ_COLOR,
          'circle-blur': 1,
          'circle-opacity': 0.55,
          'circle-radius': ['case', ['boolean', ['feature-state', 'selected'], false], 22, ['boolean', ['feature-state', 'hover'], false], 18, 12],
        },
      },
      {
        id: 'biz-dot',
        type: 'circle',
        source: 'businesses',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': BIZ_COLOR,
          'circle-stroke-color': '#fff',
          'circle-stroke-width': ['case', ['boolean', ['feature-state', 'hover'], false], 2, 1.2],
          'circle-radius': ['case', ['boolean', ['feature-state', 'hover'], false], 7.5, 5.5],
        },
      },
      {
        id: 'biz-label',
        type: 'symbol',
        source: 'businesses',
        filter: ['!', ['has', 'point_count']],
        minzoom: 15,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': FONT,
          'text-size': 11.5,
          'text-offset': [0, 1.1],
          'text-anchor': 'top',
          'text-optional': true,
        },
        paint: { 'text-color': C.label, 'text-halo-color': C.halo, 'text-halo-width': 1.6 },
      },
    ],
  }
}
