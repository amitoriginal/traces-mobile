import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { addDays } from '../src/data/dates'
import { readCityNames } from '../src/data/cityNames'
import { parsePlaces } from '../src/data/parse'
import type { Dataset } from '../src/data/types'
import { buildModel } from '../src/model'
import { areaList, inLine, inSentence } from '../src/stats/areas'
import { tellDay } from '../src/stats/day'
import { findDays, tripTitle } from '../src/stats/diary'

const LIST = readFileSync(fileURLToPath(new URL('../src/data/cityNames.txt', import.meta.url)), 'utf8')
const nameNear = readCityNames(LIST)
const photosOf = (...lines: string[]) => parsePlaces(lines.join('\n'), 'photo').points
const dataset = (part: Partial<Dataset>): Dataset => ({ isSample: false, days: [], points: [], screen: [], events: [], areaNames: [], spotNames: [], dayNotes: [], tripNames: [], ...part })

describe('the name of a city nearby', () => {
  // Bigtown lies at 47.50, 15.50, Smallville 22 km south of it, and Farm far to the southwest.
  const small = readCityNames('# a credit\n47,15;Bigtown|50|50|500;Smallville|30|50|20\n46,15;Farm|2|2|16\n0,179;East|50|95|16\n0,-180;West|50|5|900\n89,10;Pole|50|0|16')

  it('is the large one, unless a smaller one is much closer', () => {
    expect(small(47.47, 15.5)?.text).toBe('near Bigtown')
    expect(small(47.4, 15.5)?.text).toBe('near Bigtown')
    expect(small(47.3, 15.5)?.text).toBe('near Smallville')
  })

  it('comes with its distance when it is not near, and not at all from far away', () => {
    expect(small(46.6, 15.02)).toEqual({ text: '60 km from Farm', city: 'Farm' })
    expect(small(40, 15)).toBeUndefined()
  })

  it('is the next best one when it belongs to another place already', () => {
    const taken = new Set(['near Bigtown'])
    expect(small(47.47, 15.5, taken)?.text).toBe('near Smallville')
    taken.add('near Smallville')
    expect(small(47.47, 15.5, taken)?.text).toBe('10 km from Bigtown')
  })

  it('is found across the date line and next to a pole', () => {
    expect(small(0.5, -179.97)?.text).toBe('near West')
    expect(small(0.5, 179.99)?.text).toBe('near West')
    expect(small(89.6, -170)?.text).toMatch(/^\d+ km from Pole$/)
  })
})

describe('the list that ships with the app', () => {
  const cities = LIST.split('\n').slice(1).filter(Boolean).flatMap(line => line.split(';').slice(1).map(c => c.split('|')))

  it('credits GeoNames and is complete', () => {
    expect(LIST).toMatch(/^# \d+ cities by GeoNames \(https:\/\/www\.geonames\.org\), CC BY 4\.0/)
    expect(cities.length).toBe(Number(LIST.match(/^# (\d+)/)![1]))
    expect(cities.length).toBeGreaterThan(30_000)
    expect(cities.filter(([name, north, east, thousands]) => !name || !(Number(north) >= 0 && Number(north) < 100 && Number(east) >= 0 && Number(east) < 100 && Number(thousands) > 0))).toEqual([])
  })

  it('knows cities all over the world by their usual names', () => {
    const places: [number, number, string][] = [[48.21, 16.37, 'Vienna'], [47.07, 15.44, 'Graz'], [47.37, 8.54, 'Zürich'], [38.72, -9.14, 'Lisbon'], [-33.92, 18.42, 'Cape Town'], [35.68, 139.76, 'Tokyo'], [34.69, 135.5, 'Osaka'], [-22.91, -43.2, 'Rio de Janeiro'], [56.95, 24.11, 'Riga'], [64.14, -21.93, 'Reykjavík']]
    for (const [lat, lon, name] of places) expect(nameNear(lat, lon)?.text, name).toBe(`near ${name}`)
    // In the middle of an ocean there is nothing to be near to.
    expect(nameNear(-40, -120)).toBeUndefined()
  })
})

describe('places that only photos know', () => {
  const home = Array.from({ length: 60 }, (_, i) => `${addDays('2026-01-01', i)}T08:00:00Z | 48.2082 | 16.3738 | Vienna`)
  const photos = ['2025-08-14T11:00:00Z | 47.0707 | 15.4395', '2025-08-15T11:00:00Z | 47.0707 | 15.4395', '2025-08-16T11:00:00Z | 46.6249 | 14.3050', '2025-09-01T11:00:00Z | 48.2300 | 16.4100', '2025-10-01T11:00:00Z | -40.0000 | -120.0000']
  const points = [...parsePlaces(photos.join('\n'), 'photo').points, ...parsePlaces(home.join('\n'), 'log').points]
  const model = buildModel(dataset({ points }), 'all', nameNear)!
  const area = (name: string) => model.areas.find(a => a.name === name)!

  it('are called by the city they are near, and by their position where there is none', () => {
    expect(model.areas.map(a => [a.name, a.named]).sort()).toEqual([['Near 40.0°S, 120.0°W', false], ['Near Graz', false], ['Near Klagenfurt am Wörthersee', false], ['Vienna', true]])
    expect(buildModel(dataset({ points }), 'all')!.areas.map(a => a.name)).toContain('Near 47.1°N, 15.4°E')
  })

  it('keep the name that a person gave them', () => {
    const own = buildModel(dataset({ points, areaNames: [{ id: 'g', lat: 47.07, lon: 15.44, name: 'Grandma' }] }), 'all', nameNear)!
    expect(own.areas.map(a => a.name)).toContain('Grandma')
    const grandma = own.areas.find(a => a.name === 'Grandma')!
    expect([grandma.named, grandma.ownName, grandma.near]).toEqual([true, true, undefined])
  })

  it('give trips their names, which the search finds', () => {
    const diary = model.diary()
    expect(tripTitle(model.tripOf('2025-08-15')!, model)).toBe('Near Graz and near Klagenfurt am Wörthersee')
    expect(findDays(diary, 'graz').map(d => d.day)).toEqual(['2025-08-15', '2025-08-14'])
    // A position is no name, so its numbers are not found.
    expect(findDays(diary, '40.0')).toEqual([])
  })

  it('say on a day where a photo was taken', () => {
    const where = (day: string) => tellDay(model.data, day, model.spots, model.spotOf).entries.find(e => e.kind === 'photos')?.detail
    expect(where('2025-08-14')).toBe('Place near Graz')
    expect(where('2025-09-01')).toBe('Place near Vienna')
    expect(where('2025-10-01')).toBe('Unnamed place')
  })

  it('fit into lines and sentences', () => {
    const [vienna, graz, klagenfurt] = [area('Vienna'), area('Near Graz'), area('Near Klagenfurt am Wörthersee')]
    expect(areaList([graz, vienna, klagenfurt])).toBe('Near Graz, Vienna and near Klagenfurt am Wörthersee')
    expect(areaList([vienna, graz, { ...graz, id: 'other' }])).toBe('Vienna and near Graz')
    expect([inLine(vienna), inLine(graz)]).toEqual(['Vienna', 'near Graz'])
    expect([inSentence(vienna), inSentence(graz)]).toEqual(['Vienna', 'the area near Graz'])
  })
})

// What an independent review of the names found on 23 December 2026. Each of these went wrong before.
describe('names from photos', () => {
  const mountains = readCityNames('# a credit\n47,11;Valley|30|50|20\n48,11;Capital|10|50|900;Suburb|10|20|60')

  it('tell for a single place where it lies itself, and not its area', () => {
    // Most photos are 40 km from the town, and one was taken on the way, close to it.
    const points = photosOf(...[1, 2, 3, 4].map(d => `2025-06-0${d}T12:00:00Z | 47.6600 | 11.5000`), '2025-06-05T09:00:00Z | 47.4000 | 11.5000')
    const model = buildModel(dataset({ points }), 'all', mountains)!
    expect(model.areas.map(a => a.name)).toEqual(['40 km from Valley'])
    const where = (day: string) => tellDay(model.data, day, model.spots, model.spotOf).entries.find(e => e.kind === 'photos')?.detail
    expect([where('2025-06-01'), where('2025-06-05')]).toEqual(['Place 40 km from Valley', 'Place near Valley'])
  })

  it('tell two areas near the same large city apart, but name it once for a trip', () => {
    const home = Array.from({ length: 50 }, (_, i) => `${addDays('2025-01-01', i)}T08:00:00Z | 46.0000 | 14.5000`)
    const points = photosOf(...home, ...[1, 2, 3].map(d => `2025-07-0${d}T12:00:00Z | 48.1000 | 11.7500`), ...[4, 5].map(d => `2025-07-0${d}T12:00:00Z | 48.1000 | 11.2500`))
    const model = buildModel(dataset({ points }), 'all', mountains)!
    expect(model.areas.map(a => a.name).filter(name => !/\d/.test(name))).toEqual(['Near Capital', 'Near Suburb'])
    expect(tripTitle(model.tripOf('2025-07-02')!, model)).toBe('Near Capital')
    expect(findDays(model.diary(), 'capital')).toHaveLength(5)
  })

  it('are found by the search when a trip is called by them, also next to saves at home', () => {
    const home = Array.from({ length: 50 }, (_, i) => `${addDays('2025-01-01', i)}T08:00:00Z | 46.0000 | 14.5000 | Hometown`)
    // Saved once there, without a connection and so without a city.
    const saves = parsePlaces([...home, '2025-07-01T07:00:00Z | 46.0000 | 14.5000 | Hometown', '2025-07-01T11:00:00Z | 47.3000 | 11.5000', '2025-07-01T21:00:00Z | 46.0000 | 14.5000 | Hometown'].join('\n'), 'log').points
    const points = [...saves, ...photosOf(...[10, 11, 12].map(h => `2025-07-01T${h}:00:00Z | 47.3000 | 11.5000`))]
    const model = buildModel(dataset({ points }), 'all', mountains)!
    expect(tripTitle(model.tripOf('2025-07-01')!, model)).toBe('Near Valley')
    expect(findDays(model.diary(), 'valley').map(d => d.day)).toEqual(['2025-07-01'])
  })

  it('are found when typed without the letters of their language', () => {
    const points = photosOf('2025-07-01T12:00:00Z | 69.6492 | 18.9553', '2025-07-02T12:00:00Z | 51.1079 | 17.0385', '2025-07-03T12:00:00Z | 50.0647 | 19.9450')
    const diary = buildModel(dataset({ points }), 'all', nameNear)!.diary()
    const found = (text: string) => findDays(diary, text).map(d => d.day)
    expect([found('tromso'), found('Tromsø'), found('wroclaw'), found('krakow')]).toEqual([['2025-07-01'], ['2025-07-01'], ['2025-07-02'], ['2025-07-03']])
  })

  it('leave the numbers of a distance out of the search', () => {
    const points = photosOf(...[11, 12, 13].map(d => `2025-06-${d}T12:00:00Z | 47.6000 | 11.5000`), '2025-01-30T12:00:00Z | 47.3000 | 11.5000')
    const model = buildModel(dataset({ points }), 'all', mountains)!
    expect(model.areas.map(a => a.name)).toContain('30 km from Valley')
    expect(findDays(model.diary(), '30').map(d => d.day)).toEqual(['2025-01-30'])
    expect(findDays(model.diary(), 'valley')).toHaveLength(4)
  })
})
