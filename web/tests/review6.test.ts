import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildModel } from '../src/model'
import { mapBubbles } from '../src/stats/mapData'
import { tellYear, weight } from '../src/stats/year'
import { at, dataset, GRAZ, modelOf, MORNING_NOON_NIGHT, run, SALZBURG, saves, VIENNA } from './madeUp'

// What an independent review found in the page of a year and in the periods of the Map, on 24 December 2026.

describe('on the first of January', () => {
  beforeEach(() => { vi.useFakeTimers({ now: new Date('2027-01-01T12:00:00') }) })
  afterEach(() => { vi.useRealTimers() })

  // At home all of last year, and in Graz since this morning.
  const points = () => saves(...run('2026-01-01', 366, day => at(day, day === '2027-01-01' ? ['09'] : MORNING_NOON_NIGHT, day === '2027-01-01' ? GRAZ : VIENNA)).flat())

  it('the year that just ended ends, on its page and on the Map', () => {
    const model = modelOf({ points: points(), days: run('2026-01-01', 365, day => ({ date: day, steps: 5000 })) })
    const story = tellYear(model, '2026', model.diary(), '2027-01-01')
    expect(story).toMatchObject({ length: 365, away: 0, trips: [], steps: { days: 365 } })
    expect(story.areas.map(a => [a.area.name, a.days])).toEqual([['Vienna', 365]])
    const shown = (range: Parameters<typeof buildModel>[1]) => mapBubbles(buildModel(dataset({ points: points() }), range)!, 'time', false).map(b => `${b.name} ${b.days}`)
    expect(shown('2026')).toEqual(['Vienna 365'])
    expect(shown('2027')).toEqual(['Graz 1'])
    expect(shown('all')).toEqual(['Vienna 365', 'Graz 1'])
    // The new year has one day so far, which isn't over.
    expect(tellYear(model, '2027', model.diary(), '2027-01-01')).toMatchObject({ length: 1, away: 1 })
  })
})

describe('the days of a year', () => {
  it('are all of them, also when the files end in June', () => {
    const model = modelOf({ points: saves(...run('2024-10-01', 244, day => at(day, MORNING_NOON_NIGHT, VIENNA)).flat()), days: run('2025-01-01', 152, day => ({ date: day, steps: 5000 })) })
    expect(tellYear(model, '2025', model.diary(), '2026-12-24')).toMatchObject({ length: 365, steps: { days: 152 } })
    expect(tellYear(model, '2025', model.diary(), '2025-08-01').length).toBe(212)
    expect(tellYear(model, '2024', model.diary(), '2026-12-24').length).toBe(366)
  })

  it('go up to today once today has something, so a missing day is seen', () => {
    const model = modelOf({ days: run('2026-01-01', 358, day => ({ date: day, steps: 5000, ...(day === '2026-12-24' ? { inProgress: true as const } : {}) })).filter(d => d.date !== '2026-03-03') })
    expect(tellYear(model, '2026', model.diary(), '2026-12-24')).toMatchObject({ length: 358, steps: { days: 357, unfinished: true } })
    expect(tellYear(model, '2026', model.diary(), '2026-12-24').areas).toEqual([])
  })
})

it('takes the earlier of two trips of the same length for the longest', () => {
  const away = new Set(['2025-03-03', '2025-03-04', '2025-06-06', '2025-06-07'])
  const model = modelOf({ points: saves(...run('2025-01-01', 200, day => at(day, MORNING_NOON_NIGHT, away.has(day) ? (day < '2025-05' ? GRAZ : SALZBURG) : VIENNA)).flat()) })
  expect(tellYear(model, '2025', model.diary(), '2026-12-24').most.find(m => m.trip)!.much).toBe('2 days, Graz')
})

it('lets a star that nothing has beaten count as much as two others', () => {
  const of = (...days: number[]) => weight({ specials: days.map(d => ({ kind: 'steps', days: d, what: '', title: '' })) })
  expect(of(Infinity)).toBeGreaterThan(of(365, 300))
  expect(of(Infinity)).toBe(of(365, 365))
  // More than a year ago says no more than a year.
  expect(of(3000)).toBe(of(365))
  expect(of(70, 80)).toBeGreaterThan(of(140))
})

it('shows all time when a chosen year has no day any more', () => {
  const data = dataset({ days: run('2026-01-01', 60, day => ({ date: day, steps: 5000 })) })
  expect(buildModel(data, '2025')!.range).toBe('all')
  expect(buildModel(data, '2026')!.range).toBe('2026')
})

it('never lets the hours of a later year decide how an earlier one is shown', () => {
  const points = saves(...run('2025-05-01', 20, day => at(day, MORNING_NOON_NIGHT, VIENNA)).flat(), ...run('2026-05-01', 20, day => at(day, MORNING_NOON_NIGHT, VIENNA)).flat())
  const byHour = Array.from({ length: 24 }, (_, h) => (h === 13 ? 600 : 0))
  const screen = [...run('2025-05-01', 20, date => ({ date, app: 'Maps', seconds: 1800 })), ...run('2026-05-01', 20, date => ({ date, app: 'Maps', seconds: 600, byHour }))]
  const shown = (range: '2025' | '2026', close: boolean) => mapBubbles(buildModel(dataset({ points, screen }), range)!, 'screen', close).map(b => `${b.kind} ${b.shown}`)
  // Without hours a day belongs to its area as a whole, also close up. With them it belongs to single places.
  expect(shown('2025', true)).toEqual(['area 30m a day'])
  expect(shown('2026', true)).toEqual(['spot 10m a day'])
})
