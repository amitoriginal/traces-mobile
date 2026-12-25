import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec'
import type { Theme } from '../ui/theme'

/** The only outside address this app contacts, and only while the street map is switched on. */
export const STREETS_HOST = 'https://tiles.openfreemap.org/'

/** The outlines are rough: close up they can put a coastal city in the sea. So they fade out before that shows. */
const fade = (far: unknown, near: unknown) => ['interpolate', ['linear'], ['zoom'], 7.5, far, 9, near] as never

type Colors = Record<'water' | 'land' | 'border', string>

const outlines = (world: string, { water, land, border }: Colors): Pick<StyleSpecification, 'sources' | 'layers'> => (world ? {
  sources: { world: { type: 'geojson', data: world } },
  layers: [
    { id: 'world-water', type: 'background', paint: { 'background-color': fade(water, land) } },
    { id: 'world-land', type: 'fill', source: 'world', paint: { 'fill-color': land, 'fill-opacity': fade(1, 0) } },
    { id: 'world-borders', type: 'line', source: 'world', paint: { 'line-color': border, 'line-width': 0.8, 'line-opacity': fade(1, 0) } },
  ],
} : { sources: {}, layers: [{ id: 'world-water', type: 'background', paint: { 'background-color': land } }] })

/** The countries alone, in the colors of the app. `world` is where their file lies on the phone. Without one, the ground is empty. */
export const outlineStyle = (world: string, theme: Theme): StyleSpecification => ({ version: 8, ...outlines(world, theme.data) })

export interface Streets { style: StyleSpecification; tiles: { tiles: string[]; maxzoom?: number; minzoom?: number } }

/** Every address that a street map names, wherever it stands. */
const addressesIn = (value: unknown): string[] => (typeof value === 'string' ? (/^[a-z]+:\/\//i.test(value) ? [value] : [])
  : value && typeof value === 'object' ? Object.values(value).flatMap(addressesIn) : [])

/**
 * The street map with the countries below it. So there is always something to see: before the streets are there, and also where
 * they never come because there is no connection.
 *
 * The map's own part of the library loads what the style names, from any address. So a style that names another one than that of
 * the street map isn't used.
 */
export function streetStyle({ style, tiles }: Streets, world: string): StyleSpecification {
  const other = [...addressesIn({ ...style, metadata: undefined }), ...tiles.tiles].find(address => !address.startsWith(STREETS_HOST))
  if (other) throw new Error(`The street map names another address: ${other}`)
  const paint = (id: string, name: string) => (style.layers.find(layer => layer.id === id)?.paint as Record<string, string> | undefined)?.[name]
  const below = outlines(world, { water: paint('water', 'fill-color') ?? '#9ebdff', land: paint('background', 'background-color') ?? '#f8f4f0', border: '#c4bcb0' })
  const sources = Object.fromEntries(Object.entries(style.sources).map(([id, source]) => [id, 'url' in source && source.type === 'vector' ? { type: 'vector' as const, tiles: tiles.tiles, minzoom: tiles.minzoom ?? 0, maxzoom: tiles.maxzoom ?? 14 } : source]))
  return { ...style, sources: { ...below.sources, ...sources }, layers: [...below.layers, ...style.layers.filter(layer => layer.type !== 'background')] }
}
