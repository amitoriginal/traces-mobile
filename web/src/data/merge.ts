import type { CalendarEvent, DayRecord, PlacePoint } from './types'
import { distanceKm } from './parse'

const FIELDS = ['steps', 'distanceKm', 'floors'] as const

/**
 * Combines day totals from many saves. The newest file is not always the most complete one for a day,
 * because a save can be cut off partway. Daily totals only ever grow, so the highest value is the full one.
 * A day stays in progress until a save made on a later day includes it.
 */
export function mergeDays(...lists: DayRecord[][]): DayRecord[] {
  const byDay = new Map<string, DayRecord>()
  for (const record of lists.flat()) {
    const earlier = byDay.get(record.date)
    const merged: DayRecord = { ...earlier, date: record.date }
    if (record.inProgress && (!earlier || earlier.inProgress)) merged.inProgress = true
    else delete merged.inProgress
    for (const field of FIELDS) {
      const value = record[field]
      if (value !== undefined) merged[field] = Math.max(merged[field] ?? 0, value)
    }
    byDay.set(record.date, merged)
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Combines calendar files that overlap. For each day the newest file decides, so a meeting that was moved or
 * deleted disappears, also when nothing else is left on that day. The oldest day in a file is cut off at the time of saving, so it can only add events.
 */
export function mergeEvents(stored: CalendarEvent[], files: CalendarEvent[][]): CalendarEvent[] {
  const byDay = new Map<string, { savedAt: string; events: Map<string, CalendarEvent> }>()
  const addAll = (day: string, savedAt: string, events: CalendarEvent[]) => {
    const known = byDay.get(day) ?? { savedAt, events: new Map<string, CalendarEvent>() }
    events.forEach(e => known.events.set(e.key, e))
    byDay.set(day, known)
  }
  for (const e of stored) addAll(e.day, e.savedAt, [e])

  const moment = (savedAt: string) => Date.parse(savedAt) || 0
  for (const file of [...files].sort((a, b) => moment(a[0]!.savedAt) - moment(b[0]!.savedAt))) {
    const { savedAt } = file[0]!
    const days = Map.groupBy(file, e => e.day)
    const firstDay = [...days.keys()].sort()[0]!
    const oldest = days.size >= 3 ? firstDay : undefined
    for (const [day, known] of byDay) {
      const covered = day > firstDay && day <= savedAt.slice(0, 10)
      if (covered && !days.has(day) && moment(savedAt) >= moment(known.savedAt)) byDay.delete(day)
    }
    for (const [day, events] of days) {
      const known = byDay.get(day)
      if (known && moment(savedAt) < moment(known.savedAt)) continue
      if (day !== oldest) byDay.delete(day)
      addAll(day, savedAt, events)
      byDay.get(day)!.savedAt = savedAt
    }
  }
  return [...byDay.values()].flatMap(d => [...d.events.values()])
}

/** The same photo comes with a position that is about a meter off when it was read in two ways, by a shortcut and from the picture itself. */
const SAME_SPOT_KM = 0.01

/**
 * How many hours the clock of a photo's text is away from the clocks where the photo was taken. All over the world those run
 * ahead of the sun, by about 25 minutes. Europe and North America put them forward by another hour in summer.
 */
function clockOff({ time, lat, lon }: PlacePoint) {
  const [, sign, hours, minutes] = time.match(/([+-])(\d{2}):?(\d{2})$/) ?? []
  // Tunisia and Algeria lie as far north as Crete, but change no clocks.
  const isAfrica = lat < 37.5 && lon > -2 && lon < 11.5
  const hasSummerTime = (lat > 34.5 && lon > -11 && lon < 41 && !isAfrica) || (lat > 24.5 && lon < -52)
  const ahead = hasSummerTime && /^\d{4}-(0[4-9]|10)/.test(time) ? 1.4 : 0.4
  return sign ? Math.abs((sign === '-' ? -1 : 1) * (Number(hours) + Number(minutes) / 60) - lon / 15 - ahead) : Infinity
}

/**
 * Keeps each photo once. The shortcuts write a photo's time in the zone where the phone is when they run, so a photo from
 * abroad comes with one time while still there and with another one back at home. The time that fits its position stays,
 * whatever order the files are loaded in. Also returns the keys of stored photos that go for it.
 */
export function mergePhotos(stored: PlacePoint[], found: PlacePoint[]): { photos: PlacePoint[]; gone: string[] } {
  const photos: PlacePoint[] = []
  /** Which of them were taken at the same moment, whichever time zone the phone was in when it was written down. */
  const byMoment = new Map<number | string, number[]>()
  for (const p of [...stored, ...found]) {
    const moment = Date.parse(p.time) || p.time
    const then = byMoment.get(moment) ?? []
    const at = then.find(i => distanceKm(photos[i]!.lat, photos[i]!.lon, p.lat, p.lon) <= SAME_SPOT_KM)
    if (at === undefined) byMoment.set(moment, [...then, photos.push(p) - 1])
    else if (clockOff(p) < clockOff(photos[at]!) || (clockOff(p) === clockOff(photos[at]!) && p.key < photos[at]!.key)) photos[at] = p
  }
  const kept = new Set(photos.map(p => p.key))
  return { photos, gone: stored.filter(p => !kept.has(p.key)).map(p => p.key) }
}
