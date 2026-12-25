import { describe, expect, it } from 'vitest'
import { addDays, weekday } from '../src/data/dates'
import type { DayKey, DayRecord, ScreenRecord } from '../src/data/types'
import { period, yearBefore } from '../src/stats/daily'
import { at, date, GRAZ, HOME, memories, MORNING_NOON_NIGHT, photos, run, said, SALZBURG, saves, shot, stars, VIENNA } from './madeUp'

// Below these limits a star says nothing. Otherwise the best of many small numbers would be worth a word every week.

const START = '2026-01-01'
/** The 71st day, after seventy that all look the same. */
const DAY = addDays(START, 70)
const walked = (last: Partial<DayRecord>, usual: Partial<DayRecord> = { steps: 3000, floors: 1 }) => run(START, 71, day => ({ date: day, ...usual, ...(day === DAY ? last : {}) }))
const daily = (count = 71) => run(START, count, day => at(day, MORNING_NOON_NIGHT, VIENNA)).flat()
const only = (all: Record<DayKey, string[]>, ...words: string[]) => (all[DAY] ?? []).filter(s => words.some(w => s.includes(w)))

describe('what is too little for a star', () => {
  it('in steps, floors and photos', () => {
    expect(only(stars({ days: walked({ floors: 7 }) }), 'floors')).toEqual([])
    expect(only(stars({ days: walked({ floors: 8 }) }), 'floors')).toEqual(['Most floors in Traces | 8 floors'])
    // Two and a third times the usual, but few steps. And many steps, but not twice the usual.
    const usual = (steps: number, most: number, others: number) => stars({ days: run(START, 140, (day, i) => ({ date: day, steps: i === 139 ? steps : weekday(day) === weekday(addDays(START, 139)) ? others : most })) })[addDays(START, 139)]
    expect(usual(7000, 12_000, 3000)).toEqual([])
    expect(usual(9000, 12_000, 5000)).toEqual([])
    expect(usual(10_000, 12_000, 5000)).toHaveLength(1)
  })

  it('in distance and days away', () => {
    const trip = (days: number, place: string) => stars({ points: saves(...run(START, 90, (day, i) => at(day, MORNING_NOON_NIGHT, i > 70 - days && i <= 70 ? place : VIENNA)).flat()) })
    expect(only(trip(1, '48.5600 | 16.3738 | Hollabrunn'), 'Farthest')).toEqual([])
    expect(only(trip(1, GRAZ), 'Farthest')).toHaveLength(1)
    expect(only(trip(2, GRAZ), 'trip')).toEqual([])
    expect(only(trip(3, GRAZ), 'trip')).toEqual(['Longest trip in Traces | 3 days away'])
  })

  it('in a night, a morning and a ride', () => {
    const night = (usual: [string, string], last: [string, string]) => {
      const lines = run('2026-01-02', 40, day => [day, usual] as const).concat([['2026-02-11', last]])
      const all = stars({ points: saves(...lines.flatMap(([day, [bed, up]]) => [said(bed < '12' ? day : addDays(day, -1), bed, 'sleep'), said(day, up, 'wake up')])) })
      return [...all['2026-02-10'], ...all['2026-02-11']].map(s => s.split(' in ')[0])
    }
    expect(night(['03:00', '12:30'], ['02:50', '11:00'])).toEqual([])
    expect(night(['22:00', '08:00'], ['22:50', '08:00'])).toEqual([])
    expect(night(['22:00', '08:00'], ['23:10', '08:00'])).toEqual(['Latest bedtime'])
    expect(night(['23:30', '05:00'], ['23:00', '05:30'])).toEqual([])
    // Two hours are a nap, even at night.
    expect(night(['22:00', '08:00'], ['03:00', '05:00'])).toEqual([])
    const ride = (minutes: number) => stars({ points: saves(...run('2026-01-01', 13, (_, i) => addDays('2026-01-01', i * 4)).flatMap((day, i) => [said(day, '08:00', 'Car connected'), said(day, `08:${i === 12 ? minutes : 10}`, 'Car disconnected')])) })['2026-02-18']
    expect(ride(25)).toEqual([])
    expect(ride(35)).toHaveLength(1)
    // It came back after two minutes and never ended, so nobody knows how long it took.
    const open = [...run('2026-01-01', 12, (_, i) => addDays('2026-01-01', i * 4)).flatMap(day => [said(day, '08:00', 'Car connected'), said(day, '08:10', 'Car disconnected')]), said('2026-02-18', '08:00', 'Car connected'), said('2026-02-18', '10:00', 'Car disconnected'), said('2026-02-18', '10:02', 'Car connected')]
    expect(stars({ points: saves(...open) })['2026-02-18']).toEqual([])
  })

  it('in screen time and in apps that are not used every day', () => {
    const used = (day: DayKey, app: string, seconds: number): ScreenRecord => ({ date: day, app, seconds })
    const days = [{ date: addDays(START, 80), steps: 1 }]
    const screen = (last: number) => stars({ days, screen: run(START, 71, day => used(day, 'Maps', day === DAY ? last : 9000)) })[DAY]
    expect(screen(120)).toEqual([])
    expect(screen(600)).toHaveLength(1)
    const apps = (often: (i: number) => boolean) => stars({ days, screen: run(START, 71, (day, i) => [used(day, 'Maps', 9000), ...(often(i) ? [used(day, 'Radio', 60)] : [])]).flat() })[DAY].filter(s => s.includes('without'))
    expect(apps(i => i < 70)).toEqual(['First day without Radio in 70 days'])
    // Used on nearly nine of ten days, and not for the first time without it.
    expect(apps(i => i >= 8 && i < 70)).toEqual([])
  })

  it('in visits, when they come every other day', () => {
    const gym = '48.1900 | 16.3500 | Vienna'
    const spotNames = [HOME, { id: 'g', lat: 48.19, lon: 16.35, name: 'Gym', kind: 'sport' as const }]
    const every = (n: number) => Object.values(stars({ spotNames, points: saves(...daily(80), ...run(START, 80, (day, i) => (i % n === 0 ? at(day, ['18'], gym) : [])).flat()) })).flat().filter(s => s.includes('day at'))
    // The 25th day comes after 48 days with every other day, and that is too soon. The 10th after 18 days is as well.
    expect(every(2)).toEqual([])
    expect(every(4)).toEqual([`10th day at Gym in Traces | First on ${date(START)}`])
  })
})

describe('how long ago it has to be', () => {
  it('for coming back somewhere: ninety days', () => {
    const back = (after: number) => stars({ points: saves(...run(START, 200, (day, i) => at(day, MORNING_NOON_NIGHT, i === 40 || i === 40 + after ? GRAZ : VIENNA)).flat()) })[addDays(START, 40 + after)].filter(s => s.includes('again'))
    expect(back(75)).toEqual([])
    expect(back(89)).toEqual([])
    expect(back(90)).toHaveLength(1)
  })

  it('and how many days may be unknown in between', () => {
    const night = (missing: number) => stars({ points: saves(...run('2026-01-02', 41, (day, i) => (i >= 20 && i < 20 + missing ? [] : [said(addDays(day, -1), '22:30', 'sleep'), said(day, i === 40 ? '05:00' : '07:00', 'wake up')])).flat()) })['2026-02-11']
    expect(night(5)).toHaveLength(1)
    expect(night(9)).toEqual([])
    const rides = (pause: number) => {
      const days = [...run('2026-01-01', 8, (_, i) => addDays('2026-01-01', i * 3)), ...run('2026-01-01', 8, (_, i) => addDays('2026-01-22', pause + i * 3))]
      const last = days.at(-1)!
      return stars({ points: saves(...days.flatMap(day => [said(day, '08:00', 'Car connected'), said(day, day === last ? '09:30' : '08:10', 'Car disconnected')])) })[last]
    }
    expect(rides(10)).toHaveLength(1)
    expect(rides(20)).toEqual([])
    // A weekend without a save could have been spent there as well.
    const weekends = (missing?: number) => stars({ points: saves(...run('2026-01-05', 84, (day, i) => (missing !== undefined && Math.floor(i / 7) === missing && i % 7 > 4 ? [] : at(day, MORNING_NOON_NIGHT, i % 7 > 4 && i < 77 ? VIENNA : i % 7 > 4 || i % 7 < 1 ? SALZBURG : VIENNA))).flat()) })['2026-03-29'].filter(s => s.startsWith('First weekend'))
    expect(weekends()).toHaveLength(1)
    expect(weekends(7)).toEqual([])
  })

  it('never across a missing day for places and apps', () => {
    const busy = run(DAY, 6, (_, i) => `${DAY}T${10 + i}:30:00Z | ${(48.3 + i * 0.01).toFixed(4)} | 16.3738 | Vienna`)
    const places = (missing?: DayKey) => only(stars({ points: saves(...daily().filter(l => !missing || !l.startsWith(missing)), ...busy) }), 'Most places')
    expect(places()).toEqual(['Most places in Traces | 7 places in a day'])
    // Beaten by a day with more, long before the gap, so only the days since then count. They are too few.
    const more = photos(...run('2025-06-01', 9, (_, i) => `2025-06-01T${10 + i}:30:00Z | ${(48.3 + i * 0.01).toFixed(4)} | 16.3738 | Vienna`))
    const since = (missing?: DayKey) => only(stars({ points: [...more, ...saves(...daily().filter(l => !missing || !l.startsWith(missing)), ...busy)] }), 'Most places')
    expect(since()).toHaveLength(1)
    expect(since('2026-02-01')).toEqual([])
    const apps = (missing?: DayKey) => stars({ days: [{ date: addDays(START, 80), steps: 1 }], screen: run(START, 71, (day): ScreenRecord[] => (day === missing ? [] : [{ date: day, app: 'Maps', seconds: 9000 }, ...(day === DAY ? [] : [{ date: day, app: 'Radio', seconds: 60 }])])).flat() })[DAY].filter(s => s.includes('without'))
    expect(apps()).toHaveLength(1)
    expect(apps('2026-02-01')).toEqual([])
  })
})

it('takes a second city of everyday life for granted, also on the first day there', () => {
  const points = saves(...run(START, 100, (day, i) => at(day, MORNING_NOON_NIGHT, i > 50 && i % 7 < 3 ? GRAZ : VIENNA)).flat())
  expect(Object.values(stars({ points })).flat().filter(s => s.includes('Graz') && !s.startsWith('First weekend'))).toEqual([])
})

describe('the day of a week that has most to tell', () => {
  const home = (more: string[] = [], away: DayKey[] = []) => saves(...run('2025-05-01', 100, day => at(day, MORNING_NOON_NIGHT, away.includes(day) ? GRAZ : VIENNA)).flat(), ...more)
  // The date itself, 11 June 2026, has nothing to tell a year earlier.
  const best = (part: Parameters<typeof memories>[0]) => memories(part, '2026-06-11')[0].line.day.slice(5)

  it('has own words, then a star, then a trip, and then the most photos', () => {
    const earlier = ['2025-05-10', '2025-05-11']
    // Graz was visited before, so the trip has no star of its own.
    const trip = { points: [...home([], [...earlier, '2025-06-13']), ...photos(...shot('2025-06-12', 7))] }
    expect(best(trip)).toBe('06-13')
    const star = { ...trip, days: run('2025-05-01', 100, day => ({ date: day, steps: day === '2025-06-14' ? 20_000 : 3000 })) }
    expect(best(star)).toBe('06-14')
    expect(best({ ...star, dayNotes: [{ day: '2025-06-08', note: 'Swimming' }] })).toBe('06-08')
    expect(best({ points: [...home(), ...photos(...shot('2025-06-12', 1), ...shot('2025-06-13', 7))] })).toBe('06-13')
    expect(best({ points: [...home(), ...photos(...shot('2025-06-12', 6), ...shot('2025-06-13', 7))] })).toBe('06-12')
  })
})

it('compares no period longer than a year with the year before', () => {
  const series = run('2023-01-01', 1400, day => ({ date: day, value: 5000 }))
  expect(yearBefore(series, period(365, '2026-10-31', '2023-01-01'))?.days).toBe(365)
  expect(yearBefore(series, period('all', '2026-10-31', '2023-01-01'))).toBeUndefined()
})
