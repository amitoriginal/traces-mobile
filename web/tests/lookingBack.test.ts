import { describe, expect, it } from 'vitest'
import { addDays, isWeekend } from '../src/data/dates'
import { parsePlaces } from '../src/data/parse'
import type { Dataset, DayKey } from '../src/data/types'
import { buildModel } from '../src/model'
import { change, changeOf, period, photoSeries, yearBefore, yearOfWeeksBefore, type DayValue } from '../src/stats/daily'
import { onThisDay, sameDateIn } from '../src/stats/onThisDay'

const dataset = (part: Partial<Dataset>): Dataset => ({ isSample: false, days: [], points: [], screen: [], events: [], areaNames: [], spotNames: [], dayNotes: [], tripNames: [], ...part })
const run = <T>(from: DayKey, count: number, make: (day: DayKey, i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(addDays(from, i), i))

const VIENNA = '48.2082 | 16.3738 | Vienna'
const GRAZ = '47.0707 | 15.4395 | Graz'
const CAFE = '48.2000 | 16.3600 | Vienna'

/** Three years of 5,000 steps a day, with a weekend in Graz in December 2025, two days with photos in 2024 and a note in 2023. */
const data = dataset({
  days: run('2023-01-01', 1450, day => ({ date: day, steps: 5000 })),
  points: [
    ...parsePlaces(run('2025-11-01', 70, day => (day === '2025-12-20' || day === '2025-12-21' ? [`${day}T10:00:00Z | ${GRAZ}`, `${day}T18:00:00Z | ${GRAZ}`] : [`${day}T10:00:00Z | ${VIENNA}`, `${day}T18:00:00Z | ${VIENNA}`])).flat().join('\n'), 'log').points,
    ...parsePlaces([...run('2024-12-21', 7, (_, i) => `2024-12-21T12:00:${10 + i}Z | ${VIENNA}`), ...run('2024-12-25', 6, (_, i) => `2024-12-25T12:00:${10 + i}Z | ${VIENNA}`), `2025-12-26T12:00:00Z | ${CAFE}`].join('\n'), 'photo').points,
  ].sort((a, b) => a.time.localeCompare(b.time)),
  spotNames: [{ id: 'h', lat: 48.2082, lon: 16.3738, name: 'Home', kind: 'home' }],
  dayNotes: [{ day: '2023-12-26', note: 'Snow at last' }],
})
const told = (date: DayKey, part: Partial<Dataset> = {}) =>
  onThisDay(buildModel({ ...data, ...part }, 'all')!.diary(), date).map(m => `${m.line.day}${m.exact ? '' : ', near the date'}${m.plain ? ', an ordinary day' : ''}`)

describe('on this day', () => {
  it('takes the same date of every earlier year, and another day of that week when the date has nothing to tell', () => {
    expect(told('2026-12-21')).toEqual(['2025-12-21', '2024-12-21', '2023-12-21, an ordinary day'])
    expect(told('2026-12-26')[0]).toBe('2025-12-26')
    // The trip says more than a photo on the 26th. In 2024 there are about as many photos on two days, so the nearer one counts.
    expect(told('2026-12-24')).toEqual(['2025-12-21, near the date', '2024-12-25, near the date', '2023-12-26, near the date'])
  })

  it('shows an ordinary day only when its whole week is one, and nothing without data', () => {
    expect(told('2026-07-01')).toEqual(['2025-07-01, an ordinary day', '2024-07-01, an ordinary day', '2023-07-01, an ordinary day'])
    expect(told('2024-07-01')).toEqual(['2023-07-01, an ordinary day'])
    expect(told('2023-07-01')).toEqual([])
  })

  it('prefers own words, and of two days the nearer one', () => {
    const dayNotes = [{ day: '2023-12-26', note: 'Snow at last' }, { day: '2025-12-24', note: 'Ice skating' }]
    expect(told('2026-12-23', { dayNotes })[0]).toBe('2025-12-24, near the date')
    const marked = [{ day: '2023-06-28', mark: 'leave' as const }, { day: '2023-07-03', mark: 'leave' as const }]
    expect(told('2024-07-01', { dayNotes: marked })).toEqual(['2023-07-03, near the date'])
    // Being sick is no memory to bring back.
    expect(told('2024-07-01', { dayNotes: marked.map(d => ({ ...d, mark: 'sick' as const })) })).toEqual(['2023-07-01, an ordinary day'])
  })

  it('keeps the days around New Year in their own year', () => {
    // For 1 January 2026 that week begins on 29 December 2025, and it is told once.
    const dayNotes = [{ day: '2025-12-30', note: 'Fireworks from the roof' }, { day: '2025-01-02', note: 'First swim' }]
    expect(told('2027-01-01', { dayNotes, points: [], days: [...data.days, { date: '2027-01-01', steps: 10 }] }).slice(0, 2)).toEqual(['2025-12-30, near the date', '2025-01-02, near the date'])
  })

  it('knows that 29 February is missing in most years', () => {
    expect(sameDateIn(2027, '2028-02-29')).toBe('2027-02-28')
    expect(sameDateIn(2024, '2028-02-29')).toBe('2024-02-29')
    expect(sameDateIn(2027, '2028-12-31')).toBe('2027-12-31')
  })
})

describe('the same weeks of the year before', () => {
  const p = period(90, '2026-12-21', '2025-01-01')
  const every = (from: DayKey, count: number, value: (day: DayKey, i: number) => number): DayValue[] => run(from, count, (date, i) => ({ date, value: value(date, i) }))

  it('are compared day by day, also when the period before is missing', () => {
    const last = every('2025-01-01', 365, day => (day >= '2025-10-24' ? 7000 : 1000))
    const now = every('2026-10-24', 59, () => 5000)
    expect(change([...last, ...now], p)).toBeUndefined()
    // Only the 59 days known in both years count. The weeks before 24 October would pull last year's average down.
    const apart = yearBefore([...last, ...now], p)!
    expect(apart).toMatchObject({ now: 5000, days: 59 })
    expect(apart.then).toBeGreaterThan(6700)
    expect(yearOfWeeksBefore(p)).toBe('2025')
  })

  it('take the place of the period before only when that one has too many gaps', () => {
    const last = every('2025-01-01', 365, () => 8000)
    const now = every('2026-10-24', 59, () => 6000)
    expect(changeOf([...last, ...now], p)).toEqual({ share: -0.25, from: 'the same weeks of 2025' })
    const before = every('2026-06-25', 121, () => 3000)
    expect(changeOf([...last, ...before, ...now], p)?.from).toBe('the 90 days before')
    expect(changeOf(now, p)).toBeUndefined()
  })

  it('compare weekends with weekends', () => {
    // Weekends have 10,000 steps in both years, so nothing changed, however many of them the period has.
    const series = every('2025-01-01', 720, day => (isWeekend(day) ? 10_000 : 3000))
    // The 30 days before a Sunday have ten weekend days, and 365 days earlier only nine.
    const { now, then } = yearBefore(series, period(30, '2026-12-13', '2025-01-01'))!
    expect(now).toBe(then)
    expect(now).toBeCloseTo((10 * 10_000 + 20 * 3000) / 30)
  })

  it('need half of the period in both years, and at most a year', () => {
    const series = [...every('2025-01-01', 365, () => 7000), ...every('2026-11-08', 44, () => 5000)]
    expect(yearBefore(series, p)).toBeUndefined()
    expect(yearBefore(series, period(30, '2026-12-21', '2025-01-01'))?.days).toBe(30)
    expect(yearBefore(series, period('all', '2026-12-21', '2025-01-01'))).toBeUndefined()
  })

  it('have no single year when they run over New Year', () => {
    expect(yearOfWeeksBefore(period(90, '2027-01-20', '2025-01-01'))).toBeUndefined()
  })
})

it('counts a day without a photo as zero, unless a whole file is missing', () => {
  const taken = ['2026-01-01', '2026-01-01', '2026-01-04', '2026-01-27', '2026-02-18', '2026-03-01']
  const { points } = parsePlaces(taken.map((day, i) => `${day}T12:00:${10 + i}Z | ${VIENNA}`).join('\n'), 'photo')
  const series = photoSeries(points, '2026-02-20')
  // 23 days between the 4th and the 27th are too long, and 22 until 18 February are not.
  expect(series.map(d => d.date.slice(5))).toEqual(['01-01', '01-02', '01-03', '01-04', ...run('2026-01-27', 23, day => day.slice(5))])
  expect(series.filter(d => d.value).map(d => d.value)).toEqual([2, 1, 1, 1])
})
