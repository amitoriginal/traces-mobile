import { addDays, DAY_MINUTES, daysBetween, isWeekend, weekStart } from '../data/dates'
import { distanceKm } from '../data/parse'
import type { DayKey, PlaceKind, PlacePoint, TripName } from '../data/types'
import { AREA_KM, type Area } from './areas'
import { minuteOf } from './day'
import { median, photoSeries, type DayValue, type Period } from './daily'

/**
 * A save counts until the next one, but not over a longer gap than this, in minutes. It covers a night and a missed save.
 * A journey can't take longer either. Then there was a stop in between, or saves are missing.
 */
export const LONGEST_GAP = 18 * 60
/** Who spends this long at a place between two cities has stayed there, and was not only passing through. In minutes. */
const LONG_STOP = 3 * 60
/** A typical day is told in steps of half an hour. */
const SLOT = 30
/** With fewer days than this at an hour, or fewer journeys, nothing is typical yet. */
const FEW = 3
/** Any Monday works, as long as every moment is counted from the same one. */
const START: DayKey = '2000-01-03'

/** Where someone was at one moment. */
export interface Save {
  /** Minutes by the clock on the phone, counted from a fixed day. */
  at: number
  /** The real moment in milliseconds, for durations across time zones. */
  moment: number
  day: DayKey
  area: string
  spot: string
  /** Only a photo knows it. It says where someone was at a moment, and not when they came or left. */
  photo?: true
}

/** A span of time at one place. Without a place, it lies between two saves at different places. */
export interface Stretch { from: number; to: number; place?: string }

export interface Journey { to: string; left: Save; arrived: Save; minutes: number }

/** The cities with a color of their own: home, the other main one, and a third that is visited now and then. */
export interface Cities { home: string; city?: string; third?: string }
export type Whereabouts = keyof Cities | 'way' | 'elsewhere'
/** A span of time, told by what it means for this person. On the way there is no place. */
export interface Part { from: number; to: number; where: Whereabouts; place?: string }

/** The first minute of a day, counted like `Save.at`. */
export const startOf = (day: DayKey) => daysBetween(START, day) * DAY_MINUTES

/**
 * The city someone chose as home, or the one with the most days until they did. It is kept as a position, because the
 * middle of an area moves a little whenever more places are loaded.
 */
export function homeOf(areas: Area[], chosen?: { lat: number; lon: number }): Area | undefined {
  return chosenHome(areas, chosen) ?? areas[0]
}

/** The chosen city, if there is still a place near it. */
export const chosenHome = (areas: Area[], chosen?: { lat: number; lon: number }): Area | undefined =>
  chosen && areas
    .map(area => ({ area, km: distanceKm(area.lat, area.lon, chosen.lat, chosen.lon) }))
    .filter(a => a.km <= AREA_KM)
    .sort((a, b) => a.km - b.km)[0]?.area

/** All saves in order. A photo can come from someone else's phone, so photos only count on days without any other save. */
export function savesOf(points: PlacePoint[], areaOfSave: Map<string, string>, spotOf: Map<string, string>): Save[] {
  const saved = new Set(points.filter(p => p.source !== 'photo').map(p => p.day))
  const starts = new Map<DayKey, number>()
  return points.filter(p => p.source !== 'photo' || !saved.has(p.day)).map(p => {
    if (!starts.has(p.day)) starts.set(p.day, startOf(p.day))
    return { at: starts.get(p.day)! + minuteOf(p), moment: Date.parse(p.time), day: p.day, area: areaOfSave.get(p.key)!, spot: spotOf.get(p.key)!, ...(p.source === 'photo' ? { photo: true as const } : {}) }
  }).sort((a, b) => a.at - b.at)
}

/**
 * What is known between saves. Two saves at the same place mean that the time between them was spent there. Between two
 * different places someone was on the way at some point. After a long gap nothing is known, so nothing is claimed. Nor is
 * it between photos at two places, because nobody takes one right before leaving and right after arriving.
 */
export function stretchesOf(saves: Save[], by: 'area' | 'spot'): Stretch[] {
  const found: Stretch[] = []
  const add = (from: number, to: number, place?: string) => {
    const last = found.at(-1)
    if (last && last.place === place && last.to === from) last.to = to
    else found.push({ from, to, place })
  }
  saves.forEach((save, i) => {
    const before = saves[i - 1]
    const stayed = before?.[by] === save[by]
    if (before && save.at - before.at <= LONGEST_GAP && (stayed || !(before.photo || save.photo))) add(before.at, save.at, stayed ? save[by] : undefined)
    add(save.at, save.at, save[by])
  })
  return found
}

/**
 * Every move from one of two cities to the other, from the last save in the first one to the first save in the second.
 * With a longer stop on the way it is not one journey but two, and neither says how long the usual one takes. A photo in
 * each city says that there was a journey, but not when it began or how long it took.
 */
export function journeysBetween(saves: Save[], a: string, b: string): Journey[] {
  const found: Journey[] = []
  let last: Save | undefined
  let stop: Save | undefined
  let stayed = false
  for (const save of saves) {
    if (save.area !== a && save.area !== b) {
      if (stop?.area !== save.area) stop = save
      else if (save.at - stop.at >= LONG_STOP) stayed = true
      continue
    }
    if (last && last.area !== save.area && !stayed && !last.photo && !save.photo) {
      const minutes = Math.round((save.moment - last.moment) / 60_000)
      if (minutes >= 0 && minutes <= LONGEST_GAP) found.push({ to: save.area, left: last, arrived: save, minutes })
    }
    last = save
    stop = undefined
    stayed = false
  }
  return found
}

/** The same stretches, told as one of the cities, on the way, or somewhere else. A short stop during a journey is on the way. */
export function partsOf(stretches: Stretch[], journeys: Journey[], { home, city, third }: Cities): Part[] {
  const parts: Part[] = []
  let next = 0
  for (const { from, to, place } of stretches) {
    while (next < journeys.length && journeys[next]!.arrived.at < from) next++
    const travelling = next < journeys.length && from >= journeys[next]!.left.at
    const where: Whereabouts = place === home ? 'home' : place && place === city ? 'city' : !place || travelling ? 'way' : place === third ? 'third' : 'elsewhere'
    const last = parts.at(-1)
    if (last && last.where === where && last.to === from && (where === 'way' || last.place === place)) last.to = to
    else parts.push({ from, to, where, ...(where !== 'way' && { place }) })
  }
  return parts
}

/** The parts that fall into a span, cut off at both ends and counted from its start. One that ends right there is already over. */
export const partsWithin = (parts: Part[], from: number, to: number): Part[] =>
  parts.filter(p => p.from < to && (p.to > from || p.from === from)).map(p => ({ ...p, from: Math.max(p.from, from) - from, to: Math.min(p.to, to) - from }))

export function minutesPer(parts: Part[]) {
  const minutes: Record<Whereabouts, number> = { home: 0, city: 0, third: 0, way: 0, elsewhere: 0 }
  for (const p of parts) minutes[p.where] += p.to - p.from
  return minutes
}

/** The Mondays of a period, newest first. A photo from a camera with a wrong clock can lie in the future, so the period wins. */
export function weeksOf(p: Period, saves: Save[]): DayKey[] {
  if (!saves.length) return []
  const weeks: DayKey[] = []
  const [oldest, newest] = [saves[0]!.day, saves.at(-1)!.day]
  const [first, last] = [oldest > p.from ? oldest : p.from, newest < p.to ? newest : p.to]
  for (let week = weekStart(last); week >= weekStart(first); week = addDays(week, -7)) weeks.push(week)
  return weeks
}

/**
 * The two cities apart from home with the most days in the last twelve months. A year is long enough that one long trip
 * does not push a main city out, and the cities stay the same whatever period is shown.
 */
export function mainCities(areas: Area[], areaOfDay: Map<DayKey, string>, home: Area, lastDay: DayKey): { city?: Area; third?: Area } {
  const days = new Map<string, number>()
  const from = addDays(lastDay, -364)
  areaOfDay.forEach((area, day) => { if (day >= from && day <= lastDay && area !== home.id) days.set(area, (days.get(area) ?? 0) + 1) })
  const [city, third] = [...days].sort((a, b) => b[1] - a[1]).map(([id]) => areas.find(a => a.id === id))
  return { city, third }
}

/**
 * The days spent in one city only. A day with a journey, or with a save in another one of the cities, would blur a comparison.
 * So would a day that starts or ends in any other place. A short trip to a nearby town at noon changes nothing. A day that
 * only photos know never counts, because a photo or two don't tell where the rest of it was spent.
 */
export function wholeDays(areaOfDay: Map<DayKey, string>, saves: Save[], journeys: Journey[], { home, city, third }: Cities, area: string, from: DayKey, to: DayKey): DayKey[] {
  const mixed = new Set<DayKey>()
  for (const { left, arrived } of journeys) for (let day = left.day; day <= arrived.day; day = addDays(day, 1)) mixed.add(day)
  saves.forEach((save, i) => {
    const atEdge = saves[i - 1]?.day !== save.day || saves[i + 1]?.day !== save.day
    if (save.photo || (save.area !== area && (atEdge || [home, city, third].includes(save.area)))) mixed.add(save.day)
  })
  return [...areaOfDay].filter(([day, id]) => id === area && day >= from && day <= to && !mixed.has(day)).map(([day]) => day).sort()
}

/** The number of photos on each of these days, without those of which nothing is known. */
export function photosOn(days: DayKey[], points: PlacePoint[]): DayValue[] {
  const wanted = new Set(days)
  return photoSeries(points, days.at(-1) ?? '').filter(d => wanted.has(d.date))
}

/** Part of a typical day. Without a spot, that time is spent in different places from day to day. */
export interface TypicalPart { from: number; to: number; spot?: string }

/** Where a day in one city is usually spent: for every half hour, the place of at least half of the days that are known. */
export function typicalDay(saves: Save[], area: string, from: DayKey, to: DayKey): TypicalPart[] {
  const areaOfSpot = new Map(saves.map(s => [s.spot, s.area]))
  const [first, end] = [startOf(from), startOf(addDays(to, 1))]
  const known = Array<number>(DAY_MINUTES / SLOT).fill(0)
  const spots = known.map(() => new Map<string, number>())
  const slots = (s: Stretch, count: (slot: number) => void) => {
    // A half hour counts when its middle is covered.
    for (let i = Math.ceil((Math.max(s.from, first) - SLOT / 2) / SLOT); i * SLOT + SLOT / 2 < Math.min(s.to, end); i++) count(i % known.length)
  }
  for (const s of stretchesOf(saves, 'area')) if (s.place === area) slots(s, i => known[i]!++)
  for (const s of stretchesOf(saves, 'spot')) {
    if (s.place !== undefined && areaOfSpot.get(s.place) === area) slots(s, i => spots[i]!.set(s.place!, (spots[i]!.get(s.place!) ?? 0) + 1))
  }
  const parts: TypicalPart[] = []
  known.forEach((days, i) => {
    const [spot, count] = [...spots[i]!].sort((a, b) => b[1] - a[1])[0] ?? []
    const usual = days >= FEW && count !== undefined && count >= days / 2 ? spot : undefined
    const last = parts.at(-1)
    if (last && last.spot === usual) last.to = (i + 1) * SLOT
    else parts.push({ from: i * SLOT, to: (i + 1) * SLOT, spot: usual })
  })
  return parts
}

/** How long the usual journey takes, once there are enough of them. In one direction, also on which weekday and at what time. */
export function usualJourney(journeys: Journey[]) {
  if (journeys.length < FEW) return undefined
  const clock = (s: Save) => s.at % DAY_MINUTES
  const weekdays = new Map<number, number>()
  for (const { left } of journeys) {
    const weekday = Math.floor(left.at / DAY_MINUTES) % 7
    weekdays.set(weekday, (weekdays.get(weekday) ?? 0) + 1)
  }
  const [most, next] = [...weekdays].sort((a, b) => b[1] - a[1])
  const [weekday, count] = most!
  // Of two weekdays with as many journeys, neither is the usual one.
  const isUsual = count > (next?.[1] ?? 0)
  // Only the journeys on that weekday, because the middle of evenings and early mornings would be a time that never happens.
  const usual = journeys.filter(j => Math.floor(j.left.at / DAY_MINUTES) % 7 === weekday)
  return { ...(isUsual ? { weekday } : {}), share: count / journeys.length, left: median(usual.map(j => clock(j.left))), minutes: median(journeys.map(j => j.minutes)) }
}

/** From this share on, "most weekends" is true. */
const MOST = 0.7
/** Four weekends. One or two are no habit. */
const FEWEST_WEEKEND_DAYS = 8

/**
 * The city where most weekends are spent, if most weekdays are spent in the other one. Then a difference between the two
 * can come from the city or from the weekend. Both are checked, because weekdays alone would outvote the weekends.
 */
export function weekendCity(areaOfDay: Map<DayKey, string>, a: string, b: string): string | undefined {
  const share = (area: string, atWeekend: boolean) => {
    // Of all days, because weekends on trips are weekends too.
    const days = [...areaOfDay].filter(([day]) => isWeekend(day) === atWeekend)
    return days.length >= FEWEST_WEEKEND_DAYS ? days.filter(([, id]) => id === area).length / days.length : 0
  }
  return ([[a, b], [b, a]] as const).find(([weekend, week]) => share(weekend, true) >= MOST && share(week, false) >= MOST)?.[0]
}

/**
 * Minutes at each kind of place between two moments. Like a city, a place counts between two saves made there, so a
 * missing save leaves time out instead of making some up.
 */
export function minutesByKind(stretches: Stretch[], kindOf: (spot: string) => PlaceKind | undefined, from: number, to: number) {
  const minutes = new Map<PlaceKind, number>()
  for (const s of stretches) {
    const kind = s.place === undefined ? undefined : kindOf(s.place)
    if (!kind || s.to <= from || s.from >= to) continue
    minutes.set(kind, (minutes.get(kind) ?? 0) + Math.min(s.to, to) - Math.max(s.from, from))
  }
  return minutes
}

/** A second city belongs to everyday life from this share of the days on. Below it, days there are days away. */
const SECOND_CITY = 0.1

/** A city of everyday life is one to which someone comes back. In the first weeks, a single holiday is a large share of the days. */
const LEAST_STAYS = 3

/** Whether a city is part of everyday life, judged by the twelve months up to the last day, and by the stays there so far. */
export function isEveryday(areaOfDay: Map<DayKey, string>, area: string, lastDay: DayKey) {
  const days = [...areaOfDay].filter(([day]) => day <= lastDay).sort(([a], [b]) => a.localeCompare(b))
  const lately = days.filter(([day]) => day >= addDays(lastDay, -364))
  const there = lately.filter(([, id]) => id === area).length
  const stays = days.filter(([, id], i) => id === area && days[i - 1]?.[1] !== area).length
  return there > 0 && there >= lately.length * SECOND_CITY && stays >= LEAST_STAYS
}

/** In so many different weeks someone was in a city that was part of everyday life then. One long holiday isn't, nor are three short ones. */
const WEEKS_THERE = 8

/**
 * The cities of everyday life at the time of a day. Home and the second city of today always count. People move and change
 * jobs, so a city also counts for the time in which it was one: with a tenth of the days that are known in the twelve
 * months around it, in many of their weeks. Otherwise a new second city would turn every weekend in the old one into a trip.
 */
export function everydayAt(areaOfDay: Map<DayKey, string>, today: string[]): (day: DayKey) => Set<string> {
  const numberOf = (day: DayKey) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7))
  const months = Map.groupBy(areaOfDay, ([day]) => numberOf(day))
  const found = new Map<number, Set<string>>()
  return day => {
    const month = numberOf(day)
    if (!found.has(month)) {
      const around = Array.from({ length: 13 }, (_, i) => months.get(month - 6 + i) ?? [])
      const all = around.flat().length
      const often = [...Map.groupBy(around.flat(), ([, area]) => area)]
        .filter(([, days]) => days.length >= all * SECOND_CITY && new Set(days.map(([day]) => weekStart(day))).size >= WEEKS_THERE).map(([area]) => area)
      found.set(month, new Set([...today, ...often]))
    }
    return found.get(month)!
  }
}

/** The days after which the night was spent in a city of everyday life: the last save of a day and the first of the next say so. */
export const nightsAtHome = (saves: Save[], everydayOn: (day: DayKey) => Set<string>) =>
  new Set(saves.flatMap((save, i) => {
    const next = saves[i + 1]
    return next && next.day !== save.day && everydayOn(save.day).has(save.area) && everydayOn(next.day).has(next.area) ? [save.day] : []
  }))

/** Days in a row spent away from both main cities, and the name the person gave them. */
export interface Trip { from: DayKey; to: DayKey; name?: string }

/** How many days a trip has. */
export const lengthOf = ({ from, to }: Trip) => daysBetween(from, to) + 1

/**
 * Every trip: days in a row whose place lies outside home and the other main city. A day without any save ends a trip,
 * because nobody knows where it was spent, and so does a night at home between two outings. A name belongs to the trip
 * that contains its day, and the oldest one counts when two trips have grown into one.
 */
export function tripsOf(areaOfDay: Map<DayKey, string>, everydayOn: (day: DayKey) => Set<string>, names: TripName[], atHome = new Set<DayKey>()): Trip[] {
  const trips: Trip[] = []
  const away = [...areaOfDay].filter(([day, area]) => !everydayOn(day).has(area)).map(([day]) => day).sort()
  for (const day of away) {
    const last = trips.at(-1)
    if (last && addDays(last.to, 1) === day && !atHome.has(last.to)) last.to = day
    else trips.push({ from: day, to: day })
  }
  const oldestFirst = [...names].sort((a, b) => a.day.localeCompare(b.day))
  return trips.map(t => {
    const name = oldestFirst.find(n => n.day >= t.from && n.day <= t.to)?.name
    return name ? { ...t, name } : t
  })
}
