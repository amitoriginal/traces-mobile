import { describe, expect, it } from 'vitest'
import { period } from '../src/stats/daily'
import { yearsOf } from '../src/stats/diary'
import { mapBubbles } from '../src/stats/mapData'
import { buildModel } from '../src/model'
import { tellYear } from '../src/stats/year'
import { unnamedPlaces } from '../src/stats/unnamed'
import { at, dataset, GRAZ, HOME, modelOf, MORNING_NOON_NIGHT, OFFICE, photos, run, SALZBURG, saves, shot, track, VIENNA } from './madeUp'

/** Long after everything here was saved. */
const TODAY = '2026-12-24'

describe('a calendar year as a period', () => {
  it('ends with the year, or with the last full day of this one', () => {
    expect(period('2025', '2026-12-22', '2025-03-04')).toEqual({ from: '2025-01-01', to: '2025-12-31', days: 365, end: '2025-12-31' })
    expect(period('2024', '2026-12-22', '2024-03-04').days).toBe(366)
    expect(period('2026', '2026-12-22', '2025-03-04')).toEqual({ from: '2026-01-01', to: '2026-12-22', days: 356, end: '2026-12-31' })
    // On the first of January, no day of the new year is over yet.
    expect(period('2027', '2026-12-31', '2025-03-04')).toEqual({ from: '2027-01-01', to: '2027-01-01', days: 1, end: '2027-12-31' })
  })

  it('lists the years that have any day, newest first', () => {
    expect(yearsOf(['2023-05-01', '2025-01-01', '2025-06-01', '2026-12-22'])).toEqual(['2026', '2025', '2023'])
  })

  it('shows only its own places on the map, up to the last save of this year', () => {
    const inGraz = (day: string) => day === '2026-01-20' || day === '2026-02-10'
    const points = [
      ...photos(...shot('2024-06-01', 3, SALZBURG), ...shot('2025-07-01', 5, GRAZ)),
      ...saves(...at('2025-07-01', MORNING_NOON_NIGHT, GRAZ), ...run('2026-01-01', 41, day => at(day, MORNING_NOON_NIGHT, inGraz(day) ? GRAZ : VIENNA)).flat()),
    ]
    const used = (date: string, seconds: number) => ({ date, app: 'Maps', seconds, byHour: Array.from({ length: 24 }, (_, h) => (h === 13 ? seconds : 0)) })
    const screen = [used('2025-07-01', 120), used('2026-01-20', 600), used('2026-01-21', 240)]
    const days = [{ date: '2025-07-01', steps: 9000 }, { date: '2026-01-20', steps: 3000 }, { date: '2026-02-10', steps: 100, inProgress: true as const }]
    // Saved in the middle of the newest day, so the last full one is the day before.
    const shown = (range: Parameters<typeof period>[0], layer: Parameters<typeof mapBubbles>[1] = 'time') => mapBubbles(buildModel(dataset({ points, screen, days, savedAt: '2026-02-10T12:00:00Z' }), range)!, layer, false).map(b => `${b.name}: ${b.shown}`).sort()
    expect(shown('2024')).toEqual(['Salzburg: 1 day'])
    expect(shown('2025')).toEqual(['Graz: 1 day'])
    // The newest day isn't over, and still counts here.
    expect(shown('2026')).toEqual(['Graz: 2 days', 'Vienna: 39 days'])
    expect(shown('all')).toEqual(['Graz: 3 days', 'Salzburg: 1 day', 'Vienna: 39 days'])
    // Graz has other numbers in the year after.
    expect(shown('2025', 'photos')).toEqual(['Graz: 5 photos'])
    expect(shown('2025', 'steps')).toEqual([`Graz: ${(9000).toLocaleString()} steps a day`])
    expect(shown('2025', 'screen')).toEqual(['Graz: 2m a day'])
    expect(shown('2026', 'screen')).toEqual(['Graz: 10m a day', 'Vienna: 4m a day'])
  })
})

describe('a year as one story', () => {
  const away = new Set(['2025-04-10', '2025-04-11', '2025-04-12', '2025-09-01', '2025-12-31', '2026-01-01'])
  const model = modelOf({
    points: [
      ...saves(...run('2024-12-01', 420, day => at(day, MORNING_NOON_NIGHT, day === '2025-09-01' ? SALZBURG : away.has(day) ? GRAZ : VIENNA)).flat()),
      ...photos(...shot('2025-06-06', 9)),
    ],
    days: [
      ...run('2025-03-01', 200, day => ({ date: day, steps: day === '2025-05-05' ? 21_000 : 4000, distanceKm: 3, floors: day === '2025-05-05' ? 30 : 1 })),
      { date: '2026-01-02', steps: 100 },
    ],
    spotNames: [HOME],
  })
  const story = tellYear(model, '2025', model.diary(), TODAY)

  it('adds up what is known, and says for how many days', () => {
    expect(story).toMatchObject({ length: 365, steps: { value: 199 * 4000 + 21_000, days: 200, unfinished: false }, km: { value: 600, days: 200 }, photos: 9 })
    // Four days away, and the last one of the trip over New Year. Its day in January counts for the next year.
    expect(story.away).toBe(5)
    expect(story.trips.map(t => t.from)).toEqual(['2025-04-10', '2025-09-01', '2025-12-31'])
    // The trip itself is on both pages, or a year would have days away without any trip. The files end in January, and the
    // days since then are missing and not over.
    const after = tellYear(model, '2026', model.diary(), TODAY)
    expect(after).toMatchObject({ length: 357, away: 1 })
    expect(after.trips).toEqual([story.trips[2]])
    expect(after.areas.reduce((sum, a) => sum + a.days, 0)).toBe(24)
  })

  it('has the most of everything, with its day', () => {
    expect(story.most).toEqual([
      { what: 'Most steps', much: `${(21_000).toLocaleString()} steps`, day: '2025-05-05' },
      { what: 'Most floors', much: '30 floors', day: '2025-05-05' },
      { what: 'Most photos', much: '9 photos', day: '2025-06-06' },
      { what: 'Farthest from home', much: '250 km, Salzburg', day: '2025-09-01' },
      { what: 'Longest trip', much: '3 days, Graz', day: '2025-04-10', trip: story.trips[0] },
    ])
  })

  it('knows its first times, the days that stood out, and where the days went', () => {
    expect(story.firsts).toEqual([{ day: '2025-04-10', names: 'Graz' }, { day: '2025-09-01', names: 'Salzburg' }])
    expect(story.areas.map(a => [a.area.name, a.days])).toEqual([['Vienna', 360], ['Graz', 4], ['Salzburg', 1]])
    // The day in Salzburg has three stars, and the one with the most steps two that nothing has beaten.
    expect(story.top.map(d => d.day)).toContain('2025-05-05')
    expect(story.top.map(d => d.day)).toContain('2025-09-01')
    expect(story.top.length).toBeLessThanOrEqual(5)
    expect(story.top.map(d => d.day)).toEqual([...story.top.map(d => d.day)].sort())
    expect(story.special.length).toBeGreaterThanOrEqual(story.top.length)
  })

  it('takes no city of everyday life for a place far away, and no single day for a long trip', () => {
    // Half of the week in Salzburg, 250 km from home, and one day in Graz, which is nearer.
    const between = modelOf({ points: saves(...run('2025-01-01', 120, (day, i) => at(day, MORNING_NOON_NIGHT, day === '2025-03-03' ? GRAZ : i % 7 < 3 ? SALZBURG : VIENNA)).flat()) })
    const { most } = tellYear(between, '2025', between.diary(), TODAY)
    expect(most.map(m => `${m.what}: ${m.much}`)).toEqual(['Farthest from home: 140 km, Graz'])
  })

  it('picks the days on which most came together, however late in the year they are', () => {
    // Six days with the most steps in two months, one with the most floors of all, and a late one with the most in half a year.
    const high = new Set(['2025-01-10', '2025-03-13', '2025-05-14', '2025-07-15', '2025-09-15', '2025-11-16'])
    const floors: Record<string, number> = { '2025-06-20': 50, '2025-12-20': 20 }
    const busy = modelOf({ days: run('2024-12-01', 396, day => ({ date: day, steps: high.has(day) ? 7000 : 3000, floors: floors[day] ?? 1 })) })
    const { top, special } = tellYear(busy, '2025', busy.diary(), TODAY)
    expect(special).toHaveLength(8)
    expect(top).toHaveLength(5)
    expect(top.map(d => d.day)).toEqual(expect.arrayContaining(['2025-06-20', '2025-12-20']))
  })

  it('counts a trip that is still going on, up to the last save', () => {
    const going = modelOf({ points: saves(...run('2026-01-01', 41, day => at(day, MORNING_NOON_NIGHT, day === '2026-02-10' ? GRAZ : VIENNA)).flat()), days: [{ date: '2026-02-10', steps: 5, inProgress: true }], savedAt: '2026-02-10T12:00:00Z' })
    expect(tellYear(going, '2026', going.diary(), '2026-02-10')).toMatchObject({ length: 41, away: 1 })
  })

  it('says nothing of what it has nothing of', () => {
    const quiet = modelOf({ days: [{ date: '2025-05-05', steps: 10 }, { date: '2026-05-05', steps: 10 }] })
    expect(tellYear(quiet, '2025', quiet.diary(), TODAY)).toMatchObject({ length: 365, photos: 0, away: 0, trips: [], firsts: [], areas: [], most: [{ what: 'Most steps', much: '10 steps', day: '2025-05-05' }] })
  })
})

describe('places without a name', () => {
  const cafe = '48.2000 | 16.3300 | Vienna'
  const points = [
    ...saves(...run('2026-01-01', 10, day => at(day, ['09'], VIENNA)).flat(), ...run('2026-01-03', 4, day => at(day, ['12'], OFFICE)).flat(), ...at('2026-01-05', ['18', '19'], cafe)),
    ...photos(...shot('2026-01-08', 3, GRAZ)),
  ]
  const named = (spotNames: Parameters<typeof modelOf>[0]['spotNames'], skipped: { lat: number; lon: number }[] = []) => unnamedPlaces(modelOf({ points, spotNames }), skipped).map(p => [p.spot.name, p.days.length, p.photos])

  it('come with the most days first, and of those with as many the latest', () => {
    expect(named([])).toEqual([['Place in Vienna', 10, 0], ['Place in Vienna', 4, 0], ['Place in Graz', 1, 3], ['Place in Vienna', 1, 0]])
    expect(named([HOME])).toHaveLength(3)
  })

  it('leave out the ones that someone skipped, also when they moved a little', () => {
    expect(named([HOME], [{ lat: 48.2301, lon: 16.4102 }])).toEqual([['Place in Graz', 1, 3], ['Place in Vienna', 1, 0]])
    // The café is 3 km from home, and stays when home is skipped.
    expect(named([], [{ lat: 48.2082, lon: 16.3738 }])).toHaveLength(3)
  })

  it('are no points of a track, and none of a photo from the future', () => {
    const more = [...points, ...track(...at('2026-01-09', ['10', '11'], '48.3000 | 16.5000')), ...photos(...shot('2099-01-01', 2, SALZBURG))]
    expect(unnamedPlaces(modelOf({ points: more, spotNames: [HOME] }), []).map(p => p.spot.name)).toEqual(['Place in Vienna', 'Place in Graz', 'Place in Vienna'])
  })
})

it('names the farthest of several areas of one day, with a round distance', () => {
  const trip = [...at('2025-05-10', ['09', '21'], SALZBURG), ...at('2025-05-10', ['14'], '47.2692 | 11.4041 | Innsbruck')]
  const model = modelOf({ points: saves(...run('2025-03-01', 30, day => at(day, MORNING_NOON_NIGHT, VIENNA)).flat(), ...trip) })
  expect(tellYear(model, '2025', model.diary(), TODAY).most.find(m => m.what === 'Farthest from home')).toEqual({ what: 'Farthest from home', much: '390 km, Innsbruck', day: '2025-05-10' })
})
