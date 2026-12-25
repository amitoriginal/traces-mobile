import { describe, expect, it } from 'vitest'
import { addDays, isWeekend, weekday } from '../src/data/dates'
import { readCityNames } from '../src/data/cityNames'
import { parseFile } from '../src/data/parse'
import type { DayKey } from '../src/data/types'
import { compare, type DayValue } from '../src/stats/daily'
import { findInsights } from '../src/stats/insights'
import { tellYear } from '../src/stats/year'
import { at, GRAZ, modelOf, MORNING_NOON_NIGHT, run, saves, VIENNA } from './madeUp'

// 2026-05-04 is a Monday. The steps go up and down by a few hundred, so no two days are alike.
const START = '2026-05-04'
const wobble = (i: number) => (i * 37) % 200
const area = (id: string) => ({ id, name: id, lat: 0, lon: 0, named: true, ownName: false, days: 0 })
const number = (text: string) => Number(text.replace(/\D/g, ''))

describe('what stands out', () => {
  type Input = Parameters<typeof findInsights>[0]
  const find = (id: string, steps: (day: DayKey, i: number) => number, more: Partial<Input> = {}) =>
    findInsights({ steps: run(START, 196, (date, i) => ({ date, value: steps(date, i) + wobble(i) })), screen: [], lastDay: addDays(START, 195), areaOfDay: new Map(), marked: new Set(), ...more }).find(i => i.id === id)!
  /** The words without the number, and whether that is about right. */
  const says = (found: { title: string; detail: string }, about: number) => {
    const [, low = '', high = ''] = found.detail.match(/^Likely between (\S+) and (\S+)\. /) ?? []
    expect(number(low), found.detail).toBeLessThanOrEqual(number(high))
    for (const n of [number(found.title), number(low), number(high)]) expect(Math.abs(n - about), found.title).toBeLessThan(150)
    return found.title.replace(/\d[\d.,\s\u202f\u00a0]*\d/, 'N')
  }

  it('says of weekends which way it goes, and how much', () => {
    expect(says(find('weekend', day => (isWeekend(day) ? 9000 : 6000)), 3000)).toBe('N more steps a day at weekends')
    expect(says(find('weekend', day => (isWeekend(day) ? 4000 : 6000)), 2000)).toBe('N fewer steps a day at weekends')
    const alike = find('weekend', () => 6000)
    expect([alike.verdict, alike.title]).toEqual(['unclear', 'No clear difference between weekends and weekdays'])
    expect(alike.detail).toMatch(/^If there is one, it is too small .* Based on 56 weekend days and 140 weekdays\.$/)
    const marked = find('weekend', () => 6000, { marked: new Set([START]) })
    expect(marked.detail).toMatch(/139 weekdays\. One marked day is left out\.$/)
  })

  it('and the same of days in front of a screen, of two cities and of days away', () => {
    const screen = run(START, 196, (date, i) => ({ date, value: i % 2 ? 9000 + i : 3000 + i }))
    const onScreen = (long: number, short: number) => find('screen', (_, i) => (i % 2 ? long : short), { screen })
    expect(says(onScreen(4000, 7000), 3000)).toBe('N fewer steps on weekdays with more screen time')
    expect(says(onScreen(7000, 4000), 3000)).toBe('N more steps on weekdays with more screen time')
    expect(onScreen(4000, 7000).detail).toMatch(/Based on 140 weekdays\. This is a pattern, not proof of a cause\.$/)

    const places = (where: (i: number) => string) => ({ home: area('Vienna'), areaOfDay: new Map(run(START, 196, (day, i) => [day, where(i)] as const)) })
    // Every second week in the other city, weekends as well.
    const inGraz = (i: number) => Math.floor(i / 7) % 2 === 1
    const both = { ...places(i => (inGraz(i) ? 'Graz' : 'Vienna')), second: area('Graz') }
    expect(says(find('cities', (_, i) => (inGraz(i) ? 8000 : 5000), both), 3000)).toBe('On a typical day, N fewer steps in Vienna than in Graz')
    expect(says(find('cities', (_, i) => (inGraz(i) ? 5000 : 8000), both), 3000)).toBe('On a typical day, N more steps in Vienna than in Graz')
    // Five times three days away, and nothing known of the last week.
    const isAway = (i: number) => i % 35 < 3 && i < 150
    const some = { ...places(i => (isAway(i) ? 'Linz' : 'Vienna')) }
    for (let i = 189; i < 196; i++) some.areaOfDay.delete(addDays(START, i))
    const away = find('away', (_, i) => (isAway(i) ? 9000 : 5000), some)
    expect(says(away, 4000)).toBe('N more steps a day away from Vienna')
    expect(away.detail).toMatch(/Based on 15 days away and 174 in Vienna\.$/)
  })

  it('needs ten days of each kind, from five different times', () => {
    const verdicts = (isOther: (i: number) => boolean, count = 70) => {
      const kind = (other: boolean): DayValue[] => run(START, count, (date, i) => ({ date, value: (other ? 9000 : 6000) + wobble(i), i })).filter(d => isOther(d.i) === other)
      const [some, others] = [kind(true), kind(false)]
      return [compare(some, others)?.verdict, compare(others, some)?.verdict]
    }
    expect(verdicts(i => i % 14 < 2)).toEqual(['clear', 'clear'])
    expect(verdicts(i => i % 14 < 2 && i > 0)).toEqual(['too few days', 'too few days'])
    expect(verdicts(i => i % 14 < 3 && i < 56)).toEqual(['too few days', 'too few days'])
    // Five times of one kind, with only four of the other between them.
    expect(verdicts(i => i % 14 < 3, 59)).toEqual(['too few days', 'too few days'])
    expect(verdicts(i => i % 14 < 3, 62)).toEqual(['clear', 'clear'])
  })
})

describe('lines that cannot be read', () => {
  it('are counted and explained in every kind of file', () => {
    const problems = (name: string, ...lines: string[]) => parseFile(name, lines.join('\n')).problems
    expect(problems('calendar-2026-12-16.txt', '2026-12-16 | 2026-12-16 | Fine', '16 Dec 2026 | 17 Dec 2026 | Party', '2026-12-16 | soon | Lunch')).toEqual([expect.stringMatching(/^2 lines could not be read as an event\. .*ISO 8601/)])
    expect(problems('places-2026-12.txt', '16 Dec | 48.2 | 16.3', '17 Dec | 48.2 | 16.3', '2026-12-16T08:00:00Z | 95 | 16', '2026-12-16T08:00:00Z | 48 | 190')).toEqual([expect.stringMatching(/^2 saves have dates that could not be read\./), '2 lines have no usable position and were skipped.'])
    expect(problems('screentime-2026-12-15.txt', 'Mail', 'Maps')).toEqual([expect.stringMatching(/^2 lines could not be read as an app with a time/)])
    expect(problems('health-2026-12-16.txt', 'steps', '2026-12-16', '12', 'one', 'two')).toEqual([expect.stringMatching(/^2 lines could not be read\./)])
    expect(problems('2026-12-16.geojson', '{"features": []}')).toEqual(['No positions found inside.'])
    // An event without a title is an event all the same.
    expect(parseFile('calendar-2026-12-16.txt', '2026-12-16 | 2026-12-16 |').events[0]).toMatchObject({ title: 'Untitled event', allDay: true })
  })

  it('reads kilometers, miles and meters', () => {
    const km = (unit: string, value: string) => parseFile('health-2026-12-16.txt', `Distance (${unit})\n2026-12-16\n${value}`).days[0]?.distanceKm
    expect([km('km', '5.2'), km('mi', '2'), km('m', '5200')]).toEqual([5.2, 3.219, 5.2])
    // Three digits after the mark can be thousands, but nobody walks 812 kilometers in a day.
    expect([km('m', '5,321'), km('m', '5321.72'), km('m', '812.345'), km('m', '812,345')]).toEqual([5.321, 5.322, 0.812, 0.812])
  })
})

it('names the nearest of several cities far away', () => {
  const near = readCityNames('# a credit\n47,15;Farther|5|10|900;Nearer|30|50|20')
  expect(near(47.7, 15.5)).toEqual({ text: '40 km from Nearer', city: 'Nearer' })
})

it('lists the areas of a year with the most days first', () => {
  // Graz comes first in the year, and Vienna has more days.
  const model = modelOf({ points: saves(...run('2025-02-03', 40, (day, i) => at(day, MORNING_NOON_NIGHT, i < 8 ? GRAZ : VIENNA)).flat()) })
  expect(tellYear(model, '2025', model.diary(), '2026-01-05').areas.map(a => [a.area.name, a.days])).toEqual([['Vienna', 32], ['Graz', 8]])
  expect(weekday('2025-02-03')).toBe(0)
})

it('compares a week with at least four before it, and says when some of them are missing', () => {
  // 2026-06-01 is a Monday. The newest week goes from its last day back.
  const week = (known: (weeksAgo: number) => boolean) => {
    const steps = run('2026-06-01', 63, (date, i) => ({ date, value: 6000 + wobble(i), ago: 8 - Math.floor(i / 7) })).filter(d => known(d.ago))
    return findInsights({ steps, screen: [], lastDay: '2026-08-02', areaOfDay: new Map(), marked: new Set() }).find(i => i.id === 'week')?.detail.match(/The \d+ weeks (?:known )?before(?: that)?/)?.[0]
  }
  expect([week(() => true), week(ago => ago !== 3), week(ago => ago <= 4), week(ago => ago <= 3)]).toEqual(['The 8 weeks before', 'The 7 weeks known before that', 'The 4 weeks known before that', undefined])
})
