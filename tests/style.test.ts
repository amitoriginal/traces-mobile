import { expect, it } from 'vitest'
import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec'
import { STREETS_HOST, streetStyle, type Streets } from '../src/map/style'

const streets = (change: Partial<StyleSpecification> = {}, tiles = [`${STREETS_HOST}planet/2026/{z}/{x}/{y}.pbf`]): Streets => ({
  style: {
    version: 8,
    glyphs: `${STREETS_HOST}fonts/{fontstack}/{range}.pbf`,
    sprite: `${STREETS_HOST}sprites/ofm`,
    sources: { openmaptiles: { type: 'vector', url: `${STREETS_HOST}planet` } },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#f8f4f0' } },
      { id: 'water', type: 'fill', source: 'openmaptiles', 'source-layer': 'water', paint: { 'fill-color': '#9ebdff' } },
    ],
    ...change,
  },
  tiles: { tiles, maxzoom: 14 },
})

it('puts the countries below the streets, in the colors of the street map', () => {
  const { layers, sources } = streetStyle(streets(), 'file:///world.geojson')
  expect(layers.map(l => l.id)).toEqual(['world-water', 'world-land', 'world-borders', 'water'])
  expect(JSON.stringify(layers[0])).toContain('#9ebdff')
  expect(JSON.stringify(layers[1])).toContain('#f8f4f0')
  expect(sources.openmaptiles).toEqual({ type: 'vector', tiles: [`${STREETS_HOST}planet/2026/{z}/{x}/{y}.pbf`], minzoom: 0, maxzoom: 14 })
})

it('refuses a street map that names any other address, wherever it stands', () => {
  const others: Streets[] = [
    streets({ glyphs: 'https://example.com/{fontstack}/{range}.pbf' }),
    streets({ sprite: 'http://tiles.openfreemap.org/sprites' }),
    streets({ sources: { openmaptiles: { type: 'raster', tiles: ['https://tiles.openfreemap.org.example.com/{z}/{x}/{y}.png'] } } }),
    streets({}, ['https://example.com/{z}/{x}/{y}.pbf']),
  ]
  for (const other of others) expect(() => streetStyle(other, 'file:///world.geojson')).toThrow('another address')
})
