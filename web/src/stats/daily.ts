import { addDays, daysBetween, isWeekend, toDayKey, weekday, weekStart } from '../data/dates'
import type { Dataset, DayKey, PlacePoint } from '../data/types'

/** So many days up to the last full one, everything, or a calendar year such as '2025'. */
export type Range = 30 | 90 | 365 | 'all' | `${number}`
export interface DayValue { date: DayKey; value: number }

export const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length

function quantile(values: number[], q: number) {
  const sorted = [...values].sort((a, b) => a - b)
  const at = (sorted.length - 1) * q
  const low = Math.floor(at)
  return sorted[low]! + (sorted[Math.min(low + 1, sorted.length - 1)]! - sorted[low]!) * (at - low)
}

export const median = (values: number[]) => quantile(values, 0.5)

const latest = (days: DayKey[], today: DayKey) => days.reduce((max, d) => (d > max && d <= today ? d : max), '')

/**
 * Averages stop before the day of the newest save, which is still in progress, and never go past yesterday. A photo from
 * a camera with a wrong clock can claim to be from the future, and says nothing about how far the files go.
 */
export function lastFullDay(data: Dataset, today = toDayKey(new Date())): DayKey | undefined {
  const last = latest([
    latest(data.days.map(d => d.date), today),
    latest(data.screen.map(r => r.date), today),
    latest(data.points.map(p => p.day), today),
    latest(data.events.map(e => e.day), today),
  ], today)
  if (!last) return undefined
  if (last === today) return addDays(today, -1)
  return last === data.savedAt?.slice(0, 10) ? addDays(last, -1) : last
}

export interface Period {
  from: DayKey
  to: DayKey
  days: number
  /** The last day of a calendar year, which its places never go past. */
  end?: DayKey
}

export function period(range: Range, to: DayKey, firstDay: DayKey): Period {
  if (typeof range === 'string' && range !== 'all') {
    const [from, end] = [`${range}-01-01`, `${range}-12-31`]
    // This year only goes as far as its days are over. A year that has none of them yet keeps its first one.
    const last = end < to ? end : to > from ? to : from
    return { from, to: last, days: daysBetween(from, last) + 1, end }
  }
  const days = range === 'all' ? Math.max(1, daysBetween(firstDay, to) + 1) : range
  return { from: addDays(to, 1 - days), to, days }
}

/**
 * The last day of a period for places. They need no full day, so a period that runs up to now goes on to the last save.
 * On the first of January the last full day still belongs to the old year, and the new day must not.
 */
export function lastPlaceIn({ to, end }: Period, lastDay: DayKey, lastPlaceDay: DayKey): DayKey {
  const last = to === lastDay ? lastPlaceDay : to
  return end && last > end ? end : last
}

export const within = <T extends { date: DayKey }>(rows: T[], p: Period) => rows.filter(r => r.date >= p.from && r.date <= p.to)

/** The change against the period just before, or nothing if either one has too many missing days. */
export function change(series: DayValue[], p: Period): number | undefined {
  const before: Period = { from: addDays(p.from, -p.days), to: addDays(p.from, -1), days: p.days }
  const now = within(series, p)
  const then = within(series, before)
  if (now.length < p.days * 0.7 || then.length < p.days * 0.7) return undefined
  const base = mean(then.map(d => d.value))
  return base ? mean(now.map(d => d.value)) / base - 1 : undefined
}

/** 52 weeks back, every day falls on the same weekday, so weekends are compared with weekends. */
const YEAR_BACK = 52 * 7

/** Two averages of the same weeks, a year apart, and the number of days that are known in both. */
export interface YearApart { now: number; then: number; days: number }

/**
 * The same weeks of the year before, for a period of at most a year. Only days that are known in both years count, so a
 * month without data doesn't make summer look like winter. Below half of the period, nothing is said.
 */
export function yearBefore(series: DayValue[], p: Period): YearApart | undefined {
  if (p.days > 366) return undefined
  const known = new Map(series.map(d => [d.date, d.value]))
  const pairs = within(series, p).flatMap(({ date, value }) => {
    const then = known.get(addDays(date, -YEAR_BACK))
    return then === undefined ? [] : [{ value, then }]
  })
  if (pairs.length < p.days / 2) return undefined
  const then = mean(pairs.map(d => d.then))
  return then ? { now: mean(pairs.map(d => d.value)), then, days: pairs.length } : undefined
}

/** The year that those weeks lie in, or nothing when they run over a New Year. */
export function yearOfWeeksBefore({ from, to }: Period): string | undefined {
  const [first, last] = [from, to].map(d => addDays(d, -YEAR_BACK).slice(0, 4))
  return first === last ? first : undefined
}

export interface Change { share: number; from: string }

/** The change against the period just before. Where that one has too many gaps, the same weeks of the year before take its place. */
export function changeOf(series: DayValue[], p: Period): Change | undefined {
  const share = change(series, p)
  if (share !== undefined) return { share, from: `the ${p.days} days before` }
  const apart = yearBefore(series, p)
  const year = yearOfWeeksBefore(p)
  return apart && { share: apart.now / apart.then - 1, from: year ? `the same weeks of ${year}` : 'the same weeks a year earlier' }
}

/** Longer than this without any photo means that a file is missing, and not that none was taken. In days. */
export const PHOTO_GAP = 21

/** The number of photos on each day. A day without any is zero, but only between two photos that lie close enough together. */
export function photoSeries(points: PlacePoint[], lastDay: DayKey): DayValue[] {
  const count = new Map<DayKey, number>()
  for (const p of points) if (p.source === 'photo' && p.day <= lastDay) count.set(p.day, (count.get(p.day) ?? 0) + 1)
  return [...count.keys()].sort().flatMap((date, i, days) => {
    const apart = i ? daysBetween(days[i - 1]!, date) : Infinity
    const none = apart <= PHOTO_GAP + 1 ? Array.from({ length: apart - 1 }, (_, k) => ({ date: addDays(days[i - 1]!, k + 1), value: 0 })) : []
    return [...none, { date, value: count.get(date)! }]
  })
}

export type BucketSize = 'day' | 'week' | 'month'
export interface Bucket { start: DayKey; value: number | null; average: number | null; days: number }

export const bucketSize = (days: number): BucketSize => (days <= 92 ? 'day' : days <= 400 ? 'week' : 'month')

/** Daily bars for short periods, weekly or monthly averages for long ones, so bars stay readable on a phone. */
export function buckets(series: DayValue[], p: Period): Bucket[] {
  const size = bucketSize(p.days)
  const byDate = new Map(series.map(d => [d.date, d.value]))
  if (size === 'day') {
    return Array.from({ length: p.days }, (_, i) => {
      const start = addDays(p.from, i)
      const week = Array.from({ length: 7 }, (_, k) => byDate.get(addDays(start, -k))).filter(v => v !== undefined)
      const value = byDate.get(start) ?? null
      return { start, value, average: week.length >= 4 ? mean(week) : null, days: value === null ? 0 : 1 }
    })
  }
  const startOf = (d: DayKey) => (size === 'week' ? weekStart(d) : `${d.slice(0, 7)}-01`)
  const groups = new Map<DayKey, number[]>()
  for (let d = p.from; d <= p.to; d = addDays(d, 1)) if (!groups.has(startOf(d))) groups.set(startOf(d), [])
  within(series, p).forEach(d => groups.get(startOf(d.date))!.push(d.value))
  return [...groups].map(([start, values]) => ({ start, value: values.length ? mean(values) : null, average: null, days: values.length }))
}

export interface WeekdayStat { weekday: number; typical: number; low: number; high: number; days: number }

/** The middle value for each weekday, with the range that covers the middle half of those days. */
export function weekdayPattern(series: DayValue[]): WeekdayStat[] {
  return Array.from({ length: 7 }, (_, w) => {
    const values = series.filter(d => weekday(d.date) === w).map(d => d.value)
    return values.length
      ? { weekday: w, typical: median(values), low: quantile(values, 0.25), high: quantile(values, 0.75), days: values.length }
      : { weekday: w, typical: 0, low: 0, high: 0, days: 0 }
  })
}

/** A repeatable random source, so the same data always gives the same answer. */
export function randomFrom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface Comparison {
  difference: number
  low: number
  high: number
  verdict: 'clear' | 'unclear' | 'too few days'
}

/**
 * Days of one kind in a row, such as a weekend or a trip, share the weather and the company. From fewer stretches than this,
 * a difference says more about them than about the kind.
 */
const LEAST_STRETCHES = 5

/** How often days of the first kind begin, among the days of both. */
function stretchesIn(own: DayValue[], other: DayValue[]) {
  const all = [...own.map(d => ({ date: d.date, isOwn: true })), ...other.map(d => ({ date: d.date, isOwn: false }))].sort((x, y) => x.date.localeCompare(y.date))
  return all.filter((d, i) => d.isOwn && !all[i - 1]?.isOwn).length
}

/**
 * Compares two kinds of day by their middle values. The likely range comes from redrawing whole weeks,
 * not single days, because neighbouring days resemble each other and would make chance look like a pattern.
 * A difference is clear once 99 of 100 draws agree on its direction, although the range that is shown holds 95. The same few
 * questions are asked again every week, and with 95 most people would read a false pattern within a year.
 */
export function compare(a: DayValue[], b: DayValue[], draws = 600): Comparison | undefined {
  if (!a.length || !b.length) return undefined
  const weeks = new Map<DayKey, { a: number[]; b: number[] }>()
  const add = (rows: DayValue[], side: 'a' | 'b') => rows.forEach(d => {
    const key = weekStart(d.date)
    if (!weeks.has(key)) weeks.set(key, { a: [], b: [] })
    weeks.get(key)![side].push(d.value)
  })
  add(a, 'a')
  add(b, 'b')
  const groups = [...weeks.values()]
  const random = randomFrom(20261216)
  const differences: number[] = []
  for (let i = 0; i < draws; i++) {
    const drawA: number[] = []
    const drawB: number[] = []
    for (let k = 0; k < groups.length; k++) {
      const g = groups[Math.floor(random() * groups.length)]!
      drawA.push(...g.a)
      drawB.push(...g.b)
    }
    if (drawA.length && drawB.length) differences.push(median(drawA) - median(drawB))
  }
  const enough = a.length >= 10 && b.length >= 10 && stretchesIn(a, b) >= LEAST_STRETCHES && stretchesIn(b, a) >= LEAST_STRETCHES && differences.length > 0
  const low = differences.length ? quantile(differences, 0.025) : 0
  const high = differences.length ? quantile(differences, 0.975) : 0
  return {
    difference: median(a.map(d => d.value)) - median(b.map(d => d.value)),
    low, high,
    verdict: !enough ? 'too few days' : quantile(differences, 0.005) > 0 || quantile(differences, 0.995) < 0 ? 'clear' : 'unclear',
  }
}

export const weekendSplit = (series: DayValue[]) => ({
  weekend: series.filter(d => isWeekend(d.date)),
  weekdays: series.filter(d => !isWeekend(d.date)),
})
