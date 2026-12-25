// The numbers and words that stand on the screens. Until now a wrong one went unnoticed, because each part was only tested
// for its rare cases.
import { describe, expect, it } from 'vitest'
import { addDays, formatClock, formatDay } from '../src/data/dates'
import { parseCalendar, parsePlaces } from '../src/data/parse'
import type { ScreenRecord } from '../src/data/types'
import { buildModel } from '../src/model'
import { findAreas } from '../src/stats/areas'
import { mainCities, typicalDay, usualJourney, type Journey, type Save } from '../src/stats/cities'
import { buckets, change, lastFullDay, period, photoSeries, weekdayPattern } from '../src/stats/daily'
import { tellDay } from '../src/stats/day'
import { inSight, mapBubbles } from '../src/stats/mapData'
import { counted, formatDuration, knownFor, formatPercent, formatSpan, formatThousands, formatTimes, formatTripDays } from '../src/ui/format'
import { at, dataset, GRAZ, HOME, modelOf, MORNING_NOON_NIGHT, OFFICE, photos, plain, run, said, saves, shot, track, VIENNA } from './madeUp'

const DAY = '2026-03-04'
const digits = (text: string) => text.replace(/\D+/g, ' ').trim()

describe('the facts of a day', () => {
  const used = (date: string, app: string, seconds: number): ScreenRecord => ({ date, app, seconds })
  const part = {
    // The days around it have other numbers, so nothing can come from them.
    days: run('2026-03-01', 7, (date, i) => ({ date, steps: 1000 * (i + 1), distanceKm: i + 1, floors: i })),
    points: [
      ...saves(`${DAY}T08:00:00Z | ${VIENNA} | weather 4°C Rain | battery 81%`, `${DAY}T12:00:00Z | ${OFFICE} | weather 9°C Sunny | song Blue in Green`, `${DAY}T18:00:00Z | ${OFFICE}`),
      ...photos(...shot(DAY, 4), ...shot('2026-03-05', 5)),
    ],
    screen: [used(DAY, 'Mail', 60), used(DAY, 'Maps', 1200), used(DAY, 'Chess', 600), used(DAY, 'Radio', 300), used(DAY, 'Notes', 240), used(DAY, 'Clock', 120), used('2026-03-05', 'Maps', 9999)],
    events: parseCalendar(`${DAY} | ${DAY} | Birthday\n${DAY}T15:00:00Z | ${DAY}T16:00:00Z | Dentist\n${DAY}T09:00:00Z | ${DAY}T09:30:00Z | Call`).events,
  }
  const model = modelOf(part)
  const story = tellDay(model.data, DAY, model.spots, model.spotOf)

  it('are those of the day itself', () => {
    expect(story.record).toMatchObject({ steps: 4000, distanceKm: 4, floors: 3 })
    expect(story.screenSeconds).toBe(2520)
    expect(story.photos).toBe(4)
    // Around noon it says more about a day than in the morning.
    expect(story.weather).toBe('9°C Sunny')
    expect(story.allDay).toEqual(['Birthday'])
    expect(story.events.map(e => [e.title, e.from, e.to])).toEqual([['Call', 540, 570], ['Dentist', 900, 960]])
    expect(story.topApps).toEqual([['Maps', 1200], ['Chess', 600], ['Radio', 300], ['Notes', 240], ['Clock', 120]].map(([app, seconds]) => ({ app, seconds })))
  })

  it('stand next to the place where they were saved', () => {
    const lines = story.entries.map(e => [e.kind, e.minute, e.until, e.title, e.detail])
    expect(lines).toEqual([
      ['stop', 480, undefined, 'Place in Vienna', '4°C Rain · Battery 81%'],
      ['event', 540, 570, 'Call', undefined],
      ['stop', 720, undefined, 'Place in Vienna', '9°C Sunny · Playing Blue in Green'],
      // Taken somewhere else, so the stay before is over.
      ['photos', 720, undefined, '4 photos', 'Place in Vienna'],
      ['event', 900, 960, 'Dentist', undefined],
      ['stop', 1080, undefined, 'Place in Vienna', undefined],
    ])
    expect(new Set(story.entries.map(e => e.id)).size).toBe(6)
  })

  it('take the weather of the morning when nothing else is known', () => {
    const early = modelOf({ points: saves(`${DAY}T07:00:00Z | ${VIENNA} | weather 1°C Snow`, `${DAY}T12:00:00Z | ${VIENNA}`) })
    expect(tellDay(early.data, DAY, early.spots, early.spotOf).weather).toBe('1°C Snow')
  })

  it('add up in the model, over all apps, and never for a day that is marked', () => {
    expect(model.screen).toEqual([{ date: DAY, value: 2520 }, { date: '2026-03-05', value: 9999 }])
    expect(model.distance.find(d => d.date === DAY)).toEqual({ date: DAY, value: 4 })
    expect(model.floors.find(d => d.date === DAY)).toEqual({ date: DAY, value: 3 })
    const noted = modelOf({ ...part, dayNotes: [{ day: DAY, mark: 'sick' }, { day: '2026-03-05', note: 'A walk' }] })
    expect([...noted.marked]).toEqual([[DAY, 'sick']])
  })
})

describe('the bars of a chart', () => {
  const series = run('2026-01-01', 200, (date, i) => ({ date, value: i + 1 }))

  it('are single days with the average of the last seven', () => {
    const bars = buckets(series.filter(d => d.date !== '2026-02-01'), period(30, '2026-02-10', '2026-01-01'))
    expect(bars).toHaveLength(30)
    expect(bars.at(-1)).toEqual({ start: '2026-02-10', value: 41, average: 38, days: 1 })
    // Six of the seven days are known here, and none of the day itself.
    expect(bars.find(b => b.start === '2026-02-01')).toEqual({ start: '2026-02-01', value: null, average: 28.5, days: 0 })
    // With fewer than four days, an average would be the one of single days.
    const few = buckets(series.slice(0, 5), period(30, '2026-01-10', '2026-01-01'))
    expect(few.map(b => b.average).slice(-10)).toEqual([null, null, null, 2.5, 3, 3, 3, 3.5, null, null])
  })

  it('are weeks from Monday on for a year, and months beyond that', () => {
    const weeks = buckets(series, period(365, '2026-07-19', '2026-01-01'))
    expect(weeks.at(-1)).toEqual({ start: '2026-07-13', value: 197, average: null, days: 7 })
    expect(weeks[0]).toEqual({ start: '2025-07-14', value: null, average: null, days: 0 })
    const months = buckets(series, period('all', '2026-07-19', '2025-01-01'))
    expect([months.length, months.at(-2), months.at(-1)!.days]).toEqual([19, { start: '2026-06-01', value: 166.5, average: null, days: 30 }, 19])
  })

  it('show where half of the days of a weekday lie, and nothing for one without a day', () => {
    const monday = weekdayPattern(['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26', '2026-02-02'].map((date, i) => ({ date, value: (i + 1) * 1000 })))
    expect(monday[0]).toEqual({ weekday: 0, typical: 3000, low: 2000, high: 4000, days: 5 })
    expect(monday[6]).toEqual({ weekday: 6, typical: 0, low: 0, high: 0, days: 0 })
  })
})

describe('a change against the time before', () => {
  const p = period(30, '2026-03-31', '2026-01-01')
  const known = (now: number, then: number) => change([...run('2026-01-31', then, date => ({ date, value: 4000 })), ...run('2026-03-02', now, date => ({ date, value: 5000 }))], p)

  it('needs seven tenths of the days in both', () => {
    expect(known(30, 30)).toBeCloseTo(0.25)
    expect(known(21, 21)).toBeCloseTo(0.25)
    expect(known(20, 30)).toBeUndefined()
    expect(known(30, 20)).toBeUndefined()
  })

  it('counts photos, and no other saves', () => {
    expect(photoSeries([...photos(...shot(DAY, 2)), ...saves(...at(DAY, MORNING_NOON_NIGHT, VIENNA))], '2026-03-31')).toEqual([{ date: DAY, value: 2 }])
  })
})

describe('what is said of most days', () => {
  it('goes by how often it was, and not by what came first', () => {
    // One save in Linz first, and then most of them in Vienna, a few kilometers on.
    const points = saves(`${DAY}T07:00:00Z | 48.2082 | 16.3738 | Mödling`, ...run(DAY, 3, day => at(day, MORNING_NOON_NIGHT, VIENNA)).flat())
    expect(findAreas(points, []).areas.map(a => a.name)).toEqual(['Vienna'])

    // The first other city has two days, the second one five.
    const days = new Map(run('2026-03-01', 12, (day, i) => [day, i < 2 ? 'Linz' : i < 7 ? 'Graz' : 'Vienna'] as const))
    const area = (id: string) => ({ id, name: id, lat: 0, lon: 0, named: true, ownName: false, days: 0 })
    const { city, third } = mainCities(['Vienna', 'Linz', 'Graz'].map(area), days, area('Vienna'), '2026-03-12')
    expect([city?.id, third?.id]).toEqual(['Graz', 'Linz'])
  })

  it('is the place of a typical day, and the weekday of a usual journey', () => {
    const save = (day: string, hour: number, spot: string): Save => ({ at: 0, moment: Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`), day, area: 'a', spot })
    const moments = run('2026-03-02', 5, (day, i) => [save(day, 8, i ? 'office' : 'cafe'), save(day, 12, i ? 'office' : 'cafe')]).flat().map(s => ({ ...s, at: (s.moment - Date.parse('2000-01-03T00:00:00Z')) / 60_000 }))
    expect(typicalDay(moments, 'a', '2026-03-02', '2026-03-06')).toEqual([{ from: 0, to: 480, spot: undefined }, { from: 480, to: 720, spot: 'office' }, { from: 720, to: 1440, spot: undefined }])

    const leaves = (day: string, minutes: number): Journey => ({ to: 'b', left: { ...save(day, 0, 'x'), at: Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse('2000-01-03T00:00:00Z')) / 60_000) + minutes }, arrived: save(day, 23, 'y'), minutes: 180 })
    // One early on a Monday, and three on Fridays in the evening.
    expect(usualJourney([leaves('2026-03-02', 360), leaves('2026-03-06', 1080), leaves('2026-03-13', 1090), leaves('2026-03-20', 1100)])).toEqual({ weekday: 4, share: 0.75, left: 1090, minutes: 180 })
  })
})

describe('the map', () => {
  it('has the largest circle first, with what it stands for', () => {
    const points = [...saves(...run('2026-03-01', 9, (day, i) => at(day, MORNING_NOON_NIGHT, i < 2 ? GRAZ : VIENNA)).flat()), ...photos(...shot('2026-03-01', 4, GRAZ), ...shot(DAY, 1))]
    const model = modelOf({ points, days: run('2026-03-01', 9, (date, i) => ({ date, steps: i < 2 ? 9000 : 3000 })) })
    const shown = (layer: Parameters<typeof mapBubbles>[1]) => mapBubbles(model, layer, false).map(b => [b.name, b.value, b.days, b.few, b.lastDay])
    expect(shown('time')).toEqual([['Vienna', 7, 7, false, '2026-03-09'], ['Graz', 2, 2, false, '2026-03-02']])
    expect(shown('photos')).toEqual([['Graz', 4, 2, false, '2026-03-02'], ['Vienna', 1, 7, false, '2026-03-09']])
    expect(mapBubbles(modelOf({ points: points.filter(p => p.source !== 'photo') }), 'photos', false)).toEqual([])
    // An average of two days says little.
    expect(shown('steps')).toEqual([['Graz', 9000, 2, true, '2026-03-02'], ['Vienna', 3000, 7, false, '2026-03-09']])
  })

  it('counts hours on the screen where the phone was, and those before the first save nowhere', () => {
    const byHour = Array.from({ length: 24 }, (_, h) => (h === 6 ? 100 : h === 10 ? 200 : h === 20 ? 400 : 0))
    const model = modelOf({ points: [...track(`${DAY}T12:00:00Z | ${GRAZ}`).map(p => ({ ...p, source: 'log' as const })), ...saves(`${DAY}T08:30:00Z | ${VIENNA}`)], screen: [{ date: DAY, app: 'Maps', seconds: 700, byHour }], days: [{ date: '2026-03-05', steps: 1 }] })
    expect(mapBubbles(model, 'screen', false).map(b => [b.name, b.value])).toEqual([['Graz', 400], ['Vienna', 200]])
  })
})

describe('the circles on the map', () => {
  const window = { close: false, west: 15, south: 45, east: 18, north: 49 }
  const towns = (count: number) => mapBubbles(modelOf({ points: saves(...run('2026-01-01', count, (day, i) => at(day, MORNING_NOON_NIGHT, `48.2 | ${10 + i} | Town ${i}`)).flat()) }), 'time', false)

  it('are all areas, until there are too many of them', () => {
    expect(inSight(towns(40), window)).toHaveLength(40)
    expect(inSight(towns(41))).toHaveLength(41)
    // Then those on the screen, so zooming in shows the ones that were left out.
    expect(inSight(towns(41), window).map(b => b.name).sort()).toEqual(['Town 5', 'Town 6', 'Town 7', 'Town 8'])
    for (const part of [{ south: 49, north: 60 }, { south: 30, north: 48 }, { west: 60, east: 70 }]) expect(inSight(towns(41), { ...window, ...part })).toEqual([])
  })

  it('are single places only where the map is', () => {
    const model = modelOf({ points: saves(...at(DAY, ['08'], VIENNA), ...at(DAY, ['12'], '52.5200 | 13.4050 | Berlin')), spotNames: [HOME] })
    expect(inSight(mapBubbles(model, 'time', true), { ...window, close: true }).map(b => b.name)).toEqual(['Home'])
  })
})

describe('screen time on the map', () => {
  const hours = (of: Record<number, number>) => Array.from({ length: 24 }, (_, h) => of[h] ?? 0)
  const shown = (points: ReturnType<typeof saves>, ...screen: [string, Record<number, number>][]) =>
    mapBubbles(modelOf({ points, days: [{ date: '2026-03-08', steps: 1 }], screen: screen.map(([date, of]) => ({ date, app: 'Maps', seconds: 1, byHour: hours(of) })) }), 'screen', false).map(b => [b.name, b.value, b.days])

  it('stays with the last save, also when a photo came from somewhere else', () => {
    expect(shown([...saves(...at(DAY, ['08', '20'], VIENNA)), ...photos(`${DAY}T12:00:00Z | ${GRAZ}`)], [DAY, { 15: 600 }])).toEqual([['Vienna', 600, 1]])
  })

  it('counts for home on a day without a save, between an evening and a morning there', () => {
    const [before, after] = ['2026-03-03', '2026-03-05']
    expect(shown(saves(...at(before, ['21'], VIENNA), ...at(after, ['08'], VIENNA)), [DAY, { 8: 300 }])).toEqual([['Vienna', 300, 1]])
    // Up to 18 hours after a save. From three in the afternoon on, nobody knows.
    expect(shown(saves(...at(before, ['21'], VIENNA), ...at(after, ['08'], VIENNA)), [DAY, { 14: 300, 15: 600 }])).toEqual([['Vienna', 300, 1]])
    // Someone who woke up somewhere else was on the way, and nobody knows since when.
    expect(shown(saves(...at(before, ['21'], VIENNA), ...at(after, ['08'], GRAZ)), [DAY, { 8: 300 }])).toEqual([])
  })
})

describe('numbers and times in words', () => {
  it('are what the clock showed, whatever the language', () => {
    expect([9 * 60 + 5, 30, 23 * 60 + 59].map(m => Number(digits(formatClock(m)).split(' ').at(-1)))).toEqual([5, 30, 59])
    expect([9 * 60 + 5, 15 * 60].map(m => Number(digits(formatClock(m)).split(' ')[0]) % 12)).toEqual([9, 3])
    expect(digits(formatDay('2026-12-16', { day: 'numeric', month: 'numeric', year: 'numeric' })).split(' ').map(Number).sort((a, b) => a - b)).toEqual([12, 16, 2026])
  })

  it('say from when to when, and on a trip the day only once if it is the same', () => {
    const [clock, day] = [formatClock, (minute: number) => `day ${Math.floor(minute / 1440)}`]
    expect([formatTimes(422, 480), formatTimes(780, 780)]).toEqual([`${clock(422)} to ${clock(480)}`, clock(780)])
    expect(formatTimes(780, 780, day)).toBe(`${clock(780)} on day 0`)
    expect(formatTimes(1440 + 780, 1440 + 870, day)).toBe(`${clock(780)} to ${clock(870)} on day 1`)
    expect(formatTimes(1272, 1440 + 520, day)).toBe(`${clock(1272)} on day 0 to ${clock(520)} on day 1`)
  })

  it('round, and say days and hours', () => {
    expect([formatDuration(90), formatDuration(59 * 60 + 29), formatDuration(3600), formatDuration(32_340)].map(plain)).toEqual(['2m', '59m', '1h 00m', '8h 59m'])
    expect([formatSpan(45), formatSpan(190), formatSpan(1439), formatSpan(1440), formatSpan(6840)].map(plain)).toEqual(['45m', '3h 10m', '1d 0h', '1d 0h', '4d 18h'])
    expect([formatPercent(-0.256), formatPercent(0.04), formatThousands(0), formatThousands(5000)]).toEqual(['26%', '4%', '0', '5K'])
    expect([counted(1, 'day'), counted(12, 'day')]).toEqual(['1 day', '12 days'])
    // Of nothing there is nothing to say, and of most days neither.
    expect([knownFor(0, 90), knownFor(2, 90), knownFor(62, 90), knownFor(63, 90)]).toEqual([undefined, 'Known for 2 of 90 days', 'Known for 62 of 90 days', undefined])
  })

  it('give the days of a trip, with the year where nothing else says it', () => {
    const years = (from: string, to: string, withYear?: boolean) => [...formatTripDays({ from, to }, withYear).matchAll(/\d{4}/g)].map(String)
    expect(digits(formatTripDays({ from: '2026-11-14', to: '2026-11-17' })).split(' ').map(Number)).toEqual([14, 17])
    expect(years('2026-11-14', '2026-11-17')).toEqual([])
    expect(years('2026-11-14', '2026-11-17', true)).toEqual(['2026'])
    expect(years('2025-12-30', '2026-01-02')).toEqual(['2025', '2026'])
  })
})

it('starts with 30 days while there is little data, and with 90 later', () => {
  const range = (count: number) => buildModel(dataset({ days: run('2026-01-01', count, date => ({ date, steps: 1 })) }))!.range
  expect([range(40), range(60)]).toEqual([30, 90])
})

it('knows where a moment was, so a tap on it finds the place on the map', () => {
  const model = modelOf({ points: saves(said(DAY, '07:00', 'wake up'), `${DAY}T08:10:00Z | ${GRAZ} | event Car connected`) })
  expect(tellDay(model.data, DAY, model.spots, model.spotOf).entries.filter(e => e.kind === 'moment').map(e => [e.title, e.at])).toEqual([['Woke up', { lat: 48.2082, lon: 16.3738 }], ['Car connected', { lat: 47.0707, lon: 15.4395 }]])
})

it('puts photos of one place into one row within an hour, and knows where they were taken', () => {
  const photo = (time: string, place: string) => `${DAY}T${time}:00Z | ${place}`
  const taken = photos(photo('10:00', VIENNA), photo('10:40', VIENNA), photo('11:41', VIENNA), photo('12:00', GRAZ))
  const model = modelOf({ points: [...taken, ...saves(photo('10:20', VIENNA))], spotNames: [HOME] })
  const rows = tellDay(model.data, DAY, model.spots, model.spotOf).entries.filter(e => e.kind === 'photos')
  const [here, there] = [{ lat: 48.2082, lon: 16.3738 }, { lat: 47.0707, lon: 15.4395 }]
  expect(rows.map(e => [e.title, e.at])).toEqual([['2 photos', here], ['1 photo', here], ['1 photo', there]])
})

it('takes yesterday for the last full day while today is known only in part', () => {
  const today = '2026-12-16'
  expect(lastFullDay(dataset({ points: saves(`${today}T08:00:00Z | ${VIENNA}`), savedAt: '2026-12-15T20:00:00Z' }), today)).toBe('2026-12-15')
})

it('tells one sleep only once, however often the phone says that someone woke up', () => {
  const lines = [said('2026-03-03', '23:00', 'sleep'), said(DAY, '07:00', 'wake up'), said(DAY, '07:20', 'wake up')]
  const model = modelOf({ points: saves(...lines), spotNames: [HOME] })
  const story = tellDay(model.data, DAY, model.spots, model.spotOf)
  expect(story.entries.filter(e => e.kind === 'moment').map(e => [e.minute, e.detail && plain(e.detail)])).toEqual([[420, '8h 00m after going to sleep'], [440, undefined]])
})

it('reads what phones really write: a mark at the start, narrow spaces and meters', () => {
  const [point] = parsePlaces(`\uFEFF${DAY}T08:00:00Z\u00a0| 48,2082 | 16,3738 | Bad\u202fIschl`, 'log').points
  expect(point).toMatchObject({ day: DAY, city: 'Bad Ischl' })
  expect(addDays(point!.day, 1)).toBe('2026-03-05')
})
