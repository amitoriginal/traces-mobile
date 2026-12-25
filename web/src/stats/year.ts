import { addDays, daysBetween, daysFrom } from '../data/dates'
import { distanceKm } from '../data/parse'
import type { DayKey } from '../data/types'
import type { Model } from '../model'
import { counted, formatCount } from '../ui/format'
import { daysPerArea, shortName, type Area } from './areas'
import { lengthOf, type Trip } from './cities'
import { lastPlaceIn, period, type Range } from './daily'
import { totalOf, tripTitle, type DiaryDay, type Total } from './diary'
import { NEW_HERE } from './special'

/** So many days that stood out are shown at first. */
const TOP = 5

/** The most of something in a year: how much, and the day or the trip it was. */
export interface Most { what: string; much: string; day: DayKey; trip?: Trip }

export interface YearStory {
  /** Its days so far, whether anything is known about them or not. */
  length: number
  steps?: Total
  km?: Total
  photos: number
  /** Every trip with a day in this year. One over New Year belongs to both. */
  trips: Trip[]
  away: number
  most: Most[]
  /** All days with a star, and the few on which most came together, both oldest first. */
  special: DiaryDay[]
  top: DiaryDay[]
  /** Places that were new in Traces, by the day of the first visit. */
  firsts: { day: DayKey; names: string }[]
  /** Where most of each day was spent, the area with the most days first. Empty when no place is known at all. */
  areas: { area: Area; days: number }[]
}

/** How much came together on a day. Each star counts up to one year back, and one that nothing has beaten counts double. */
export const weight = (d: Pick<DiaryDay, 'specials'>) => d.specials.reduce((sum, s) => sum + (s.days === Infinity ? 2 : Math.min(s.days, 365) / 365), 0)

/** A calendar year as one story. `diary` comes newest first, as the model gives it. */
export function tellYear(model: Omit<Model, 'range' | 'period' | 'diary'>, year: string, diary: DiaryDay[], today: DayKey): YearStory {
  const { areas, areaOfDay, everydayOn, home, lastDay, lastPlaceDay } = model
  const whole = period(year as Range, lastDay, lastDay)
  const [from, end] = [whole.from, whole.end!]
  const days = diary.filter(d => d.day.startsWith(year)).reverse()
  const trips = model.trips.filter(t => t.from <= end && t.to >= from)

  const most: Most[] = []
  /** The first day that has the most, if any has something at all. */
  const best = (what: string, value: (d: DiaryDay) => number | undefined, say: (value: number, d: DiaryDay) => string) => {
    const top = days.reduce<{ d: DiaryDay; value: number } | undefined>((max, d) => {
      const of = value(d) ?? 0
      return of > (max?.value ?? 0) ? { d, value: of } : max
    }, undefined)
    if (top) most.push({ what, much: say(top.value, top.d), day: top.d.day })
  }
  best('Most steps', d => d.record?.steps, v => `${formatCount(v)} steps`)
  best('Most floors', d => d.record?.floors, v => counted(v, 'floor'))
  best('Most photos', d => d.photos, v => counted(v, 'photo'))
  if (home) {
    const away = (d: DiaryDay) => d.areas.filter(a => !everydayOn(d.day).has(a.id)).map(area => ({ area, km: distanceKm(home.lat, home.lon, area.lat, area.lon) })).sort((a, b) => b.km - a.km)[0]
    best('Farthest from home', d => away(d)?.km, (v, d) => {
      const { area } = away(d)!
      return `${formatCount(Math.round(v / 10) * 10)} km, ${shortName(area)}`
    })
  }
  const longest = trips.reduce<Trip | undefined>((max, t) => (max && lengthOf(max) >= lengthOf(t) ? max : t), undefined)
  if (longest && lengthOf(longest) > 1) most.push({ what: 'Longest trip', much: `${lengthOf(longest)} days, ${tripTitle(longest, model).replace(/^Near /, 'near ')}`, day: longest.from, trip: longest })

  const special = days.filter(d => d.specials.length)
  const top = [...special].sort((a, b) => weight(b) - weight(a)).slice(0, TOP).sort((a, b) => a.day.localeCompare(b.day))
  const until = lastPlaceIn(whole, lastDay, lastPlaceDay)
  const spent = daysPerArea(areaOfDay, from, until)
  // This year counts up to yesterday, or to a day that already has something. The files can end long before that, and
  // then the days since are missing, and not over.
  const newest = [addDays(today, -1), days.at(-1)?.day ?? from].sort().at(-1)!
  return {
    length: daysBetween(from, newest < end ? newest : end) + 1,
    steps: totalOf(days, 'steps'),
    km: totalOf(days, 'distanceKm'),
    photos: days.reduce((sum, d) => sum + d.photos, 0),
    trips,
    away: daysFrom(from, until).filter(day => model.tripOf(day)).length,
    most,
    special,
    top,
    firsts: days.flatMap(d => d.specials.filter(s => s.kind === 'first').map(s => ({ day: d.day, names: s.what.slice(NEW_HERE.length) }))),
    areas: [...spent].sort((a, b) => b[1] - a[1]).flatMap(([id, count]) => {
      const area = areas.find(a => a.id === id)
      return area ? [{ area, days: count }] : []
    }),
  }
}
