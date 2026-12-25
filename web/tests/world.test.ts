import { readFileSync } from 'node:fs'
import type { FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { expect, it } from 'vitest'
import { forFlatMap } from '../src/map/world'

const topology = JSON.parse(readFileSync('node_modules/world-atlas/countries-50m.json', 'utf8')) as Topology<{ countries: GeometryCollection }>
const world = feature(topology, topology.objects.countries) as FeatureCollection

const rings = (map: FeatureCollection) =>
  map.features.flatMap(f => {
    const g = f.geometry as Polygon | MultiPolygon
    const all: Position[][] = g.type === 'Polygon' ? g.coordinates : g.coordinates.flat()
    return all.map(ring => ({ name: String(f.properties?.name), ring }))
  })

const jumps = (map: FeatureCollection) =>
  rings(map).filter(({ ring }) => ring.some(([lon, lat], i) => i > 0 && Math.abs(lat) < 90 && Math.abs(lon - ring[i - 1][0]) > 180)).map(r => r.name)

it('keeps every outline from jumping across the map', () => {
  expect(jumps(world)).toContain('Russia')
  expect(jumps(forFlatMap(world))).toEqual([])
})

it('leaves ordinary countries exactly as they were', () => {
  const portugal = (map: FeatureCollection) => rings(map).filter(r => r.name === 'Portugal')
  expect(portugal(forFlatMap(world))).toEqual(portugal(world))
})
