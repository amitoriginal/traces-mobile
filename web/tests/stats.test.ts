import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, formatDay, weekday } from '../src/data/dates'
import { makeSample } from '../src/data/sample'
import { findAreas } from '../src/stats/areas'
import { buckets, change, compare, lastFullDay, period, randomFrom, weekdayPattern } from '../src/stats/daily'
import { findInsights } from '../src/stats/insights'

const series = (from: string, values: number[]) => values.map((value, i) => ({ date: addDays(from, i), value }))

describe('days', () => {
  it('counts across clock changes and leap days', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2)
    expect(weekday('2026-12-14')).toBe(0)
  })

  it('leaves out the day that is still in progress', () => {
    const data = { ...makeSample('2026-12-16'), savedAt: '2026-12-16T21:40:00Z' }
    expect(lastFullDay(data, '2026-12-16')).toBe('2026-12-15')
    expect(lastFullDay(data, '2026-12-20')).toBe('2026-12-15')
  })
})

describe('periods', () => {
  const p = period(30, '2026-12-15', '2026-01-01')

  it('compares with the period before only when both are mostly complete', () => {
    const before = series(addDays(p.from, -30), Array(30).fill(5000))
    const now = series(p.from, Array(30).fill(6000))
    expect(change([...before, ...now], p)).toBeCloseTo(0.2)
    expect(change(now, p)).toBeUndefined()
  })

  it('keeps missing days as gaps, not zeros', () => {
    const b = buckets(series('2026-12-10', [4000]), p)
    expect(b).toHaveLength(30)
    expect(b.filter(x => x.value !== null)).toHaveLength(1)
  })

  it('uses weeks for a year', () => {
    const b = buckets(series('2026-01-01', Array(349).fill(1)), period(365, '2026-12-15', '2026-01-01'))
    expect(b.length).toBeLessThanOrEqual(54)
  })
})

it('finds the middle value of each weekday', () => {
  const pattern = weekdayPattern(series('2026-12-07', [1, 2, 3, 4, 5, 6, 7, 3, 2, 3, 4, 5, 6, 7]))
  expect(pattern[0]).toMatchObject({ typical: 2, days: 2 })
})

describe('comparing two kinds of day', () => {
  const random = randomFrom(3)
  /** Days that change between two kinds, each for so many days in a row, with their own usual steps. */
  const noisy = (n: number, inARow: number, a: number, b: number) => {
    const days = series('2026-01-01', Array.from({ length: n }, (_, i) => (Math.floor(i / inARow) % 2 ? b : a) + random() * 1000))
    return [0, 1].map(kind => days.filter((_, i) => Math.floor(i / inARow) % 2 === kind)) as [typeof days, typeof days]
  }

  it('calls a large difference clear', () => {
    expect(compare(...noisy(200, 10, 9000, 6000))?.verdict).toBe('clear')
  })

  it('does not claim a difference that is not there', () => {
    expect(compare(...noisy(200, 10, 6000, 6000))?.verdict).toBe('unclear')
  })

  it('asks for more days when there are few', () => {
    expect(compare(...noisy(16, 1, 9000, 6000))?.verdict).toBe('too few days')
  })

  it('asks for more when all days of one kind lie in a few stretches, such as two long trips or life before a move', () => {
    expect(compare(...noisy(200, 25, 9000, 6000))?.verdict).toBe('too few days')
    expect(compare(...noisy(200, 100, 9000, 6000))?.verdict).toBe('too few days')
  })

  it('rarely sees a pattern in a few trips whose days resemble each other', () => {
    let claims = 0
    for (let run = 0; run < 60; run++) {
      const r = randomFrom(run + 500)
      const trips = Array.from({ length: 6 }, () => (r() - 0.5) * 4000)
      const year = series('2026-01-01', Array.from({ length: 360 }, (_, i) => 6000 + (i % 60 < 5 ? trips[Math.floor(i / 60)]! : 0) + (r() - 0.5) * 3000))
      if (compare(year.filter((_, i) => i % 60 < 5), year.filter((_, i) => i % 60 >= 5), 300)?.verdict === 'clear') claims++
    }
    expect(claims).toBeLessThanOrEqual(8)
  })

  it('rarely sees a weekend effect in data that only drifts', () => {
    let claims = 0
    for (let run = 0; run < 60; run++) {
      const r = randomFrom(run + 100)
      let level = 0
      const drift = series('2026-01-01', Array.from({ length: 180 }, () => (level = level * 0.6 + (r() - 0.5) * 2000) + 6000))
      const c = compare(drift.filter(d => weekday(d.date) >= 5), drift.filter(d => weekday(d.date) < 5), 300)
      if (c?.verdict === 'clear') claims++
    }
    // 5% of 60 would be 3 by chance alone.
    expect(claims).toBeLessThanOrEqual(8)
  })
})

describe('areas', () => {
  const data = makeSample('2026-12-16')

  it('groups points into the cities of the made-up trips', () => {
    const { areas, areaOfDay } = findAreas(data.points, [])
    expect(areas.map(a => a.name).sort()).toEqual(['Coimbra', 'Lagos', 'Lisbon', 'Madrid', 'Paris', 'Porto', 'Seville'])
    expect(areas[0].name).toBe('Lisbon')
    expect(areaOfDay.size).toBe(421)
  })

  it('uses a name the person gave when there is no city', () => {
    const points = data.points.filter(p => p.city === 'Paris').map(p => ({ ...p, city: undefined }))
    expect(findAreas(points, []).areas[0].named).toBe(false)
    expect(findAreas(points, [{ id: 'x', lat: 48.86, lon: 2.35, name: 'Paris trip' }]).areas[0].name).toBe('Paris trip')
  })
})

it('writes insights that match the made-up data', () => {
  const data = makeSample('2026-12-16')
  const { areas, areaOfDay } = findAreas(data.points, [])
  const totals = new Map<string, number>()
  data.screen.forEach(r => totals.set(r.date, (totals.get(r.date) ?? 0) + r.seconds))
  const insights = findInsights({
    steps: data.days.filter(d => d.date < '2026-12-16').map(d => ({ date: d.date, value: d.steps! })),
    screen: [...totals].map(([date, value]) => ({ date, value })),
    lastDay: '2026-12-15',
    home: areas.find(a => a.name === 'Porto'),
    second: areas.find(a => a.name === 'Lisbon'),
    areaOfDay,
    marked: new Set(),
  })
  expect(insights.map(i => i.id)).toEqual(['week', 'weekend', 'cities', 'screen'])
  // Nearly every weekend is spent in Porto, so only weekdays can tell the two cities apart.
  expect(insights.find(i => i.id === 'weekend')?.detail).toMatch(/most weekends in Porto, so the city can be the reason too/)
  expect(insights.find(i => i.id === 'cities')?.title).toMatch(/^On a typical weekday, .+ steps in Porto than in Lisbon$|between weekdays in Porto and Lisbon$/)
})

describe('findings about places', () => {
  const steps = Array.from({ length: 200 }, (_, i) => ({ date: addDays('2026-05-04', i), value: 5000 + (i * 37) % 900 + (i % 7 >= 5 ? 2500 : 0) }))
  const area = (id: string) => ({ id, name: id, lat: 0, lon: 0, named: true, ownName: false, days: 0 })
  const find = (home: string, second: string | undefined, where: (i: number) => string) =>
    findInsights({ steps, screen: [], lastDay: steps.at(-1)!.date, home: area(home), second: second ? area(second) : undefined, areaOfDay: new Map(steps.map((d, i) => [d.date, where(i)])), marked: new Set() })

  it('never calls weekends at home days away, whichever city is home', () => {
    for (const [home, second] of [['Zurich', 'Geneva'], ['Geneva', 'Zurich']] as const) {
      const found = find(home, second, i => (i % 7 >= 5 ? 'Geneva' : 'Zurich'))
      expect(found.map(i => i.id)).not.toContain('away')
      // There was no weekday in Geneva, so nothing can be said about the city itself.
      expect(found.map(i => i.id)).not.toContain('cities')
      expect(found.find(i => i.id === 'weekend')?.detail).toMatch(/most weekends in Geneva/)
    }
  })

  it('asks for more weekdays instead of saying that there is no difference', () => {
    const found = find('Geneva', 'Zurich', i => (i % 7 >= 5 || i % 50 === 0 ? 'Geneva' : 'Zurich')).find(i => i.id === 'cities')
    expect(found).toMatchObject({ verdict: 'too few days', title: 'Weekdays in Geneva against Zurich' })
    expect(found?.detail).toMatch(/^Not enough days yet: 4 weekdays in Geneva and 140 in Zurich\. This needs at least 10 of each, from five stays or more\.$/)
  })

  it('still compares days away for someone with one home and a few trips', () => {
    // All days of a single trip share its weather and its company, so they say nothing about being away.
    expect(find('Zurich', undefined, i => (i > 180 && i < 196 ? 'Vienna' : 'Zurich')).find(i => i.id === 'away')).toMatchObject({ verdict: 'too few days', detail: 'Not enough days yet: 15 days away and 185 in Zurich. This needs at least 10 of each, from five trips or more.' })
  })

  it('compares two cities on all days when the weekends are mixed', () => {
    const found = find('Zurich', 'Geneva', i => (Math.floor(i / 7) % 2 ? 'Geneva' : 'Zurich')).find(i => i.id === 'cities')
    expect(found?.title).toMatch(/^No clear difference between days in Zurich and Geneva$|^On a typical day, .+ steps in Zurich than in Geneva$/)
  })
})

it('says of a usual week between what the others lie, and only of an unusual one how far it is off', () => {
  // Nine weeks up to a Sunday, each with the same steps every day.
  const week = (...weeks: number[]) => {
    const steps = weeks.flatMap((value, w) => Array.from({ length: 7 }, (_, i) => ({ date: addDays('2026-05-04', w * 7 + i), value })))
    return findInsights({ steps, screen: [], lastDay: steps.at(-1)!.date, areaOfDay: new Map(), marked: new Set() }).find(i => i.id === 'week')!
  }
  // The last day is named, because the files can be weeks old when someone reads this.
  const upTo = formatDay('2026-07-05', { day: 'numeric', month: 'short' })
  expect(week(4000, 9000, 7500, 7600, 7500, 7600, 7500, 7600, 5500)).toMatchObject({ verdict: 'unclear', title: 'A week like many others', detail: `5,500 steps a day in the week up to ${upTo}. The 8 weeks before had between 4,000 and 9,000.` })
  expect(week(4000, 9000, 7500, 7500, 7500, 7500, 7500, 7500, 3000)).toMatchObject({ verdict: 'clear', title: 'Your least active week of the last 9', detail: `3,000 steps a day in the week up to ${upTo}, 60% below your usual 7,500.` })
  // A week as high as the highest one before is not the highest.
  expect(week(4000, 9000, 7500, 7500, 7500, 7500, 7500, 7500, 9000).verdict).toBe('unclear')
  // A difference that rounds to nothing still has a direction.
  expect(week(7490, 7500, 7500, 7500, 7500, 7500, 7500, 7510, 7520)).toMatchObject({ title: 'Your most active week of the last 9', detail: `7,520 steps a day in the week up to ${upTo}, less than 1% above your usual 7,500.` })
  expect(week(7490, 7500, 7500, 7500, 7500, 7500, 7500, 7510, 7480)).toMatchObject({ title: 'Your least active week of the last 9', detail: `7,480 steps a day in the week up to ${upTo}, less than 1% below your usual 7,500.` })
})

it('leaves marked days out of the comparisons, and says how many', () => {
  // 2026-05-04 is a Monday, so 200 days hold 56 weekend days.
  const steps = Array.from({ length: 200 }, (_, i) => ({ date: addDays('2026-05-04', i), value: 5000 + (i * 37) % 900 + (i % 7 >= 5 ? 2500 : 0) }))
  const wednesdays = new Set(steps.filter((_, i) => i % 7 === 2).slice(-3).map(d => d.date))
  const weekend = (marked: Set<string>) => findInsights({ steps, screen: [], lastDay: steps.at(-1)!.date, areaOfDay: new Map(), marked }).find(i => i.id === 'weekend')!
  expect(weekend(new Set()).detail).toMatch(/56 weekend days and 144 weekdays\.$/)
  expect(weekend(wednesdays).detail).toMatch(/56 weekend days and 141 weekdays\. 3 marked days are left out\.$/)
})
