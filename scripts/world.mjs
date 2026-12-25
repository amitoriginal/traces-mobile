// Makes assets/world.geojson, the outlines of the countries that every map shows until the streets are there. They are Natural
// Earth's, from the library world-atlas, and in the public domain. Two decimals are about a kilometer, which is all the drawing knows.
import { readFileSync, writeFileSync } from 'node:fs'
import { feature } from 'topojson-client'
import { forFlatMap } from '../web/src/map/world.ts'

const topology = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url), 'utf8'))
const round = part => (typeof part === 'number' ? Math.round(part * 100) / 100 : part.map(round))
/** Points that rounding has moved onto the one before them. */
const thin = part => (typeof part[0][0] === 'number' ? part.filter((p, i) => !i || p[0] !== part[i - 1][0] || p[1] !== part[i - 1][1]) : part.map(thin))
const { features } = forFlatMap(feature(topology, topology.objects.countries))
const outlines = features.map(({ geometry }) => ({ type: 'Feature', properties: {}, geometry: { type: geometry.type, coordinates: thin(round(geometry.coordinates)) } }))
const text = JSON.stringify({ type: 'FeatureCollection', features: outlines })
writeFileSync(new URL('../assets/world.geojson', import.meta.url), `${text}\n`)
console.log(`${outlines.length} countries, ${Math.round(text.length / 1000)} KB`)
