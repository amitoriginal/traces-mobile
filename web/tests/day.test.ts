import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, formatClock, toDayKey } from '../src/data/dates'
import { db, deleteEverything, loadFiles, nameSpot } from '../src/data/db'
import { parseCalendar, parsePlaces, parseScreenTime } from '../src/data/parse'
import { makeSample } from '../src/data/sample'
import type { Dataset } from '../src/data/types'
import { buildModel } from '../src/model'
import { placeAt, sameStop, tellDay, type Stop } from '../src/stats/day'
import { mapBubbles } from '../src/stats/mapData'
import { findSpots } from '../src/stats/spots'
import { formatDuration, formatSpan } from '../src/ui/format'
import { plain } from './madeUp'

const dataset = (part: Partial<Dataset>): Dataset => ({ isSample: false, days: [], points: [], screen: [], events: [], areaNames: [], spotNames: [], dayNotes: [], tripNames: [], ...part })
const file = (name: string, text: string) => new File([text], name)
const yesterday = addDays(toDayKey(new Date()), -1)

beforeEach(deleteEverything)

describe('hours on the screen in the story of a day', () => {
  const day = '2026-12-15'
  const hours = (busy: Record<number, number>) => Array.from({ length: 24 }, (_, h) => (busy[h] ?? 0) * 60)
  const app = (name: string, busy: Record<number, number>) => ({ date: day, app: name, seconds: hours(busy).reduce((sum, s) => sum + s, 0), byHour: hours(busy) })
  const story = (screen: Dataset['screen'], ...times: string[]) => {
    const { points } = parsePlaces(times.map(t => `${day}T${t}:00Z | 48.2082 | 16.3738 | Vienna`).join('\n'), 'log')
    const model = buildModel(dataset({ points, screen }))!
    return tellDay(model.data, day, model.spots, model.spotOf).entries
  }
  const lines = (entries: ReturnType<typeof story>) => entries.map(e => plain([e.minute / 60, e.title, e.until && e.until / 60, e.detail].filter(v => v !== undefined).join(' | ')))

  it('that follow each other are one line, with all the time between them', () => {
    // 11:00 is a quiet hour. It gets no line of its own, but its ten minutes belong to the stretch.
    const entries = story([app('Maps', { 8: 25, 10: 30, 11: 10, 12: 40, 13: 25 }), app('Mail', { 10: 15, 13: 20 })], '09:30')
    expect(lines(entries)).toEqual(['8 | 25m on screen | 9 | Maps 25m', '9.5 | Place in Vienna', '10 | 2h 20m on screen | 14 | Maps 1h 45m, Mail 35m'])
    // Each busy hour is still there for someone who wants to see it.
    expect(entries[0].hours).toBeUndefined()
    expect(lines(entries[2].hours!)).toEqual(['10 | 45m on screen | 11 | Maps 30m, Mail 15m', '12 | 40m on screen | 13 | Maps 40m', '13 | 45m on screen | 14 | Maps 25m, Mail 20m'])
    expect(new Set(entries.flatMap(e => e.hours ?? [e]).map(e => e.id)).size).toBe(5)
  })

  it('begin a new line after two quiet hours, but not after one', () => {
    expect(lines(story([app('Maps', { 9: 25, 21: 25 })], '08:00'))).toEqual(['8 | Place in Vienna', '9 | 25m on screen | 10 | Maps 25m', '21 | 25m on screen | 22 | Maps 25m'])
    expect(lines(story([app('Maps', { 9: 25, 11: 25, 14: 25 })], '08:00'))).toEqual(['8 | Place in Vienna', '9 | 50m on screen | 12 | Maps 50m', '14 | 25m on screen | 15 | Maps 25m'])
  })

  it('need twenty minutes, and name only apps that were used for more than a minute', () => {
    expect(lines(story([app('Maps', { 9: 20, 13: 19 })], '08:00'))).toEqual(['8 | Place in Vienna', '9 | 20m on screen | 10 | Maps 20m'])
    const [, hour] = story([app('Maps', { 9: 30 }), { ...app('Mail', { 9: 0 }), seconds: 60, byHour: hours({ 9: 1 }) }], '08:00')
    expect([plain(hour.title), plain(hour.detail!)]).toEqual(['31m on screen', 'Maps 30m'])
    // The name of an app and its time stay on one line.
    expect(hour.detail).toBe('Maps\u00a030m')
  })

  it('start a new line after each place, however busy the day was', () => {
    const entries = story([app('Maps', Object.fromEntries(Array.from({ length: 16 }, (_, i) => [i + 7, 30])))], '07:04', '15:00')
    expect(lines(entries)).toEqual(['7 | 30m on screen | 8 | Maps 30m', '7.066666666666666 | Place in Vienna | 15', '8 | 7h 30m on screen | 23 | Maps 7h 30m'])
  })
})

it('never lets a line break between a number and its unit, or before PM', () => {
  for (const text of [formatClock(30), formatClock(23 * 60 + 30), formatDuration(32_340), formatSpan(3 * 1440)]) expect(text).not.toMatch(/[^\S\u00a0]/)
  expect(plain(formatDuration(32_340))).toBe('8h 59m')
})

describe('reading the new files', () => {
  it('reads events, all-day events and titles with a line in them', () => {
    const parsed = parseCalendar('saved 2026-12-16T21:00:00Z\n2026-12-15T09:30:00Z | 2026-12-15T10:00:00Z | Team | weekly\n2026-12-15T00:00:00Z | 2026-12-15T23:59:00Z | Birthday')
    expect(parsed.problems).toEqual([])
    expect(parsed.events.map(e => [e.title, e.allDay])).toEqual([['Team | weekly', false], ['Birthday', true]])
  })

  it('reads screen time hour by hour and adds up the day', () => {
    const parsed = parseScreenTime('hour 8\nSafari (10m)\nMail (5m)\nhour 9\nhour 21\nSafari (30m)', 'screentime-2026-12-15.txt')
    expect(parsed.problems).toEqual([])
    const safari = parsed.screen.find(r => r.app === 'Safari')!
    expect(safari.seconds).toBe(2400)
    expect([safari.byHour![8], safari.byHour![21]]).toEqual([600, 1800])
  })

  it('reads extras after the city in any order', () => {
    const [point] = parsePlaces('2026-12-15T08:00:00Z | 47.38 | 8.54 | Zurich | song Blue in Green | weather 4°C Cloudy | something else', 'log').points
    expect(point).toMatchObject({ city: 'Zurich', weather: '4°C Cloudy', song: 'Blue in Green' })
  })
})

describe('calendar files that overlap', () => {
  const events = async () => (await db.events.orderBy('day').toArray()).map(e => `${e.day} ${e.title}`)

  it('let the newest file decide, whatever the file names are', async () => {
    const older = file('calendar-history.txt', 'saved 2026-12-10T21:00:00Z\n2026-12-09T09:00:00Z | 2026-12-09T10:00:00Z | Old plan')
    const newer = file('calendar-2026-12-11.txt', 'saved 2026-12-11T21:00:00Z\n2026-12-09T14:00:00Z | 2026-12-09T15:00:00Z | Moved plan')
    await loadFiles([newer, older])
    expect(await events()).toEqual(['2026-12-09 Moved plan'])
    await loadFiles([older])
    expect(await events()).toEqual(['2026-12-09 Moved plan'])
  })

  it('only add to the oldest day of a file, which is cut off', async () => {
    await loadFiles([file('calendar-a.txt', 'saved 2026-12-10T21:00:00Z\n2026-12-08T08:00:00Z | 2026-12-08T09:00:00Z | Morning')])
    await loadFiles([file('calendar-b.txt', 'saved 2026-12-15T21:00:00Z\n2026-12-08T22:00:00Z | 2026-12-08T23:00:00Z | Evening\n2026-12-09T08:00:00Z | 2026-12-09T09:00:00Z | A\n2026-12-10T08:00:00Z | 2026-12-10T09:00:00Z | B')])
    expect(await events()).toEqual(['2026-12-08 Morning', '2026-12-08 Evening', '2026-12-09 A', '2026-12-10 B'])
  })
})

describe('single places', () => {
  const at = (time: string, lat: number, lon: number) => `${yesterday}T${time}:00Z | ${lat} | ${lon} | Zurich`

  it('join saves within 200 meters and keep others apart', () => {
    const { points } = parsePlaces([at('08:00', 47.38, 8.54), at('09:00', 47.3805, 8.5403), at('12:00', 47.39, 8.52)].join('\n'), 'log')
    const { spots, spotOf } = findSpots(points, [{ id: 'x', lat: 47.3801, lon: 8.5401, name: 'Home' }])
    expect(spots.size).toBe(2)
    expect(points.map(p => spots.get(spotOf.get(p.key)!)!.name)).toEqual(['Home', 'Home', 'Place in Zurich'])
  })

  it('work across the date line and near the poles', () => {
    const { points } = parsePlaces('2026-12-15T08:00:00Z | 89.9 | 179.9\n2026-12-15T09:00:00Z | -16.5 | -179.9', 'log')
    expect(findSpots(points, []).spots.size).toBe(2)
  })

  it('can be renamed', async () => {
    await nameSpot({ id: 'a', lat: 47.38, lon: 8.54 }, 'Home')
    await nameSpot({ id: 'b', lat: 47.3803, lon: 8.54 }, 'Flat')
    await nameSpot({ id: 'c', lat: 47.39, lon: 8.54 }, 'Work')
    expect((await db.spotNames.toArray()).map(n => n.name).sort()).toEqual(['Flat', 'Work'])
  })
})

describe('a day', () => {
  const lines = [`08:00 47.38 8.54`, `09:00 47.3801 8.54`, `13:00 47.39 8.52`, `19:00 47.38 8.54`].map(l => l.split(' '))
  const points = [
    ...parsePlaces(lines.map(([t, a, o]) => `${yesterday}T${t}:00Z | ${a} | ${o} | Zurich`).join('\n'), 'log').points,
    ...parsePlaces([`${yesterday}T13:05:00Z | 47.39 | 8.52`, `${yesterday}T13:20:00Z | 47.39 | 8.52`].join('\n'), 'photo').points,
  ]
  const screen = parseScreenTime('hour 13\nMaps (25m)\nhour 14\nMaps (5m)', `screentime-${yesterday}.txt`).screen
  const { events } = parseCalendar(`${yesterday}T23:00:00Z | ${addDays(yesterday, 1)}T01:00:00Z | Late show`)
  const model = buildModel(dataset({ points, screen, events }))!
  const story = tellDay(model.data, yesterday, model.spots, model.spotOf)

  it('joins saves into stops and photos into groups', () => {
    expect(story.stops.map(s => [s.from, s.to])).toEqual([[480, 540], [780, 780], [1140, 1140]])
    expect(story.entries.find(e => e.kind === 'photos')?.title).toBe('2 photos')
  })

  it('lists only busy hours and ends events at midnight', () => {
    expect(story.entries.filter(e => e.kind === 'screen')).toHaveLength(1)
    expect(story.events).toEqual([{ title: 'Late show', from: 1380, to: 1440 }])
  })

  it('never guesses a place before the first save', () => {
    expect(placeAt(story.route, 479)).toBeUndefined()
    expect(placeAt(story.route, 700)?.minute).toBe(540)
  })

  it('counts screen time where it happened', () => {
    const places = mapBubbles(model, 'screen', true)
    expect(places).toHaveLength(1)
    expect(places[0]).toMatchObject({ lat: 47.39, value: 1800 })
  })
})

describe('a stop that someone opened', () => {
  const at = (id: string, from: number, to = from) => ({ spot: { id }, lat: 0, lon: 0, from, to }) as Stop

  it('is found by its place, also when two were saved in the same minute', () => {
    const stops = [at('home', 420, 480), at('bakery', 480), at('home', 540)]
    expect(stops.map(s => sameStop(stops, s)?.spot.id)).toEqual(['home', 'bakery', 'home'])
  })

  it('is found by its time when a new name joined its place with one nearby', () => {
    expect(sameStop([at('work', 300), at('home', 420, 540)], at('bakery', 480))?.spot.id).toBe('home')
    expect(sameStop([at('work', 300), at('home', 420, 460)], at('bakery', 480))).toBeUndefined()
  })
})

describe('the map with sample data', () => {
  const model = buildModel(makeSample(), 365)!

  it('shows areas from afar and single places up close', () => {
    expect(mapBubbles(model, 'time', false).map(b => b.name)).toContain('Lisbon')
    const close = mapBubbles(model, 'time', true)
    expect(close[0].kind).toBe('spot')
    expect(close.map(b => b.name)).toEqual(expect.arrayContaining(['Home', 'Work', 'Gym', 'Park']))
  })

  it('always shows steps for whole areas', () => expect(mapBubbles(model, 'steps', true).every(b => b.kind === 'area')).toBe(true))

  it('stays fast with a large photo library', () => {
    const many = Array.from({ length: 20000 }, (_, i) => `2024-01-${String(1 + (i % 28)).padStart(2, '0')}T10:${String(i % 60).padStart(2, '0')}:00Z | ${(40 + (i * 7919 % 100000) / 10000).toFixed(5)} | ${((i * 104729 % 100000) / 10000).toFixed(5)}`)
    const { points } = parsePlaces(many.join('\n'), 'photo')
    const started = performance.now()
    findSpots(points, [])
    // Comparing each photo with every place takes over ten seconds. The limit is generous, because a busy computer is slow.
    expect(performance.now() - started).toBeLessThan(8000)
  })
})
