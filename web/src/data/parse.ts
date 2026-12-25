import { isIsoDate, toDayKey } from './dates'
import { parseBackup } from './entries'
import { counted } from '../ui/format'
import type { CalendarEvent, DayKey, DayRecord, FileKind, ParsedFile, PlacePoint, PointSource, ScreenRecord } from './types'

const ISO_HINT = 'In the shortcut, tap the date and set Date Format to ISO 8601.'

/**
 * What Shortcuts can save text as. A photo or a program file may start with the same word as one of ours.
 * An ending of digits is part of a date, as in "health-16.12.2026".
 */
const TEXT_FILE = /^[^.]+$|\.(?:txt|text|csv|md|rtf|json|html?|\d+)$/

export function fileKind(name: string): FileKind {
  const n = name.toLowerCase()
  if (n.endsWith('.geojson')) return 'track'
  if (!TEXT_FILE.test(n)) return 'unknown'
  if (n.startsWith('health')) return 'health'
  if (n.startsWith('places') || n.startsWith('location')) return 'location'
  if (n.startsWith('photos')) return 'photos'
  if (n.startsWith('screentime')) return 'screentime'
  if (n.startsWith('calendar')) return 'calendar'
  if (n.startsWith('backup')) return 'backup'
  return 'unknown'
}

const empty = (kind: FileKind): ParsedFile => ({ kind, days: [], points: [], screen: [], events: [], problems: [] })

/** The lines of a file, with one plain space for any others. Thousands of them in a row would keep some patterns busy for minutes. */
const linesOf = (text: string) => text.split(/\r\n|\r|\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)

/**
 * Reads a number the way the phone's region writes it. "5,321" is five thousand steps,
 * but "5,321" kilometers is five and a bit, so the caller says which kind it expects.
 */
export function parseNumber(text: string, expect: 'whole' | 'decimal'): number | undefined {
  const raw = text.trim().replace(/\u2212/g, '-').replace(/[\s'’]/g, '').match(/^-?[\d.,]*\d/)?.[0]
  if (!raw) return undefined
  let plain: string
  if (expect === 'whole' && /^-?\d{1,3}(?:[.,]\d{3})+$/.test(raw)) {
    plain = raw.replace(/[.,]/g, '')
  } else {
    const decimalAt = Math.max(raw.lastIndexOf('.'), raw.lastIndexOf(','))
    plain = decimalAt < 0 ? raw : `${raw.slice(0, decimalAt).replace(/[.,]/g, '')}.${raw.slice(decimalAt + 1)}`
  }
  const value = Number(plain)
  if (!Number.isFinite(value)) return undefined
  return expect === 'whole' ? Math.round(value) : value
}

type Metric = 'steps' | 'distanceKm' | 'floors'
/** Kilometers in a meter. */
const METERS = 0.001

function metricHeader(line: string): { metric: Metric; scale: number } | undefined {
  const m = line.toLowerCase().match(/^(steps|distance|floors)(?:\s*\(?(km|mi|m)\)?)?:?$/)
  if (!m) return undefined
  if (m[1] === 'steps') return { metric: 'steps', scale: 1 }
  if (m[1] === 'floors') return { metric: 'floors', scale: 1 }
  return { metric: 'distanceKm', scale: m[2] === 'mi' ? 1.609344 : m[2] === 'm' ? METERS : 1 }
}

/** More than anyone manages in a day. A larger number means its decimal mark was taken for a thousands mark. */
const DAILY_LIMIT = { steps: 200_000, floors: 2_000, meters: 200_000 }

function readValue(line: string, { metric, scale }: Pick<Block, 'metric' | 'scale'>): number | undefined {
  if (!/^[\d.,'’\s]+(?:[a-z/ ]*)$/i.test(line)) return undefined
  if (metric === 'distanceKm' && scale !== METERS) return parseNumber(line, 'decimal')
  // Meters are counted like steps, so "5,321" are five thousand of them. But "812.345" are not even one kilometer.
  const value = parseNumber(line, 'whole')
  if (value === undefined || value <= DAILY_LIMIT[metric === 'distanceKm' ? 'meters' : metric]) return value
  return Math.round(parseNumber(line, 'decimal')!)
}

interface Block { name: string; metric: Metric; scale: number; dates: string[]; values: number[] }

function problemWith({ name, dates, values }: Block): string | undefined {
  if (dates.length !== values.length) {
    return `${name}: ${counted(dates.length, 'date')} but ${counted(values.length, 'value')}, so this part was skipped.`
  }
  if (new Set(dates.map(d => d.slice(0, 10))).size < dates.length) {
    return `${name}: some days appear more than once, so this part was skipped. In the shortcut, set Group by to Day in Find Health Samples.`
  }
  return undefined
}

/**
 * A steps file for one calendar year, such as health-2025.txt. Spaces around a typed year, as QuickType adds, are fine, and so
 * is the number of a second copy, as in "health-2025 2.txt".
 */
const WHOLE_YEAR = /^health-\s*\d{4}(?:\s+\d{1,2})?\s*(?:\.[a-z]+)?$/i

/**
 * Health files hold one block per measure: its name, then a list of dates, then a list of values.
 *   steps / 2026-12-15 / 2026-12-16 / 8012 / 5321
 */
export function parseHealth(text: string, name = ''): ParsedFile {
  const out = empty('health')
  const blocks: Block[] = []
  let strayLines = 0
  let block: Block | undefined

  for (const line of linesOf(text)) {
    const saved = line.match(/^saved:?\s+(\S+)/i)
    const header = metricHeader(line)
    if (saved) {
      // Without this moment, the unfinished day of saving would count as a full one, so an unreadable one is no small matter.
      if (isIsoDate(saved[1]!)) out.savedAt = saved[1]!
      else strayLines++
    } else if (header) {
      block = { name: line.charAt(0).toUpperCase() + line.slice(1).replace(/:$/, ''), ...header, dates: [], values: [] }
      blocks.push(block)
    } else if (block && isIsoDate(line)) {
      block.dates.push(line)
    } else {
      const value = block && readValue(line, block)
      if (value !== undefined) block!.values.push(value)
      else {
        strayLines++
        // The name of a measure that is unknown here. What follows belongs to it, and not to the measure above.
        if (/^\p{L}/u.test(line)) block = undefined
      }
    }
  }

  // A search such as "the last 60 days" may start partway through its first day, so the oldest day in a file is left
  // out: the save before this one has it in full, and a missing day beats a wrong one. A file for a whole year, such as
  // health-2025.txt, starts at midnight on 1 January, so its first day is complete and stays.
  const daysInFile = [...new Set(blocks.flatMap(b => b.dates.map(d => d.slice(0, 10))))].sort()
  const cutOff = daysInFile.length >= 3 && !WHOLE_YEAR.test(name) ? daysInFile[0] : undefined

  const byDay = new Map<string, DayRecord>()
  let hasFloors = false
  for (const block of blocks) {
    const problem = problemWith(block)
    if (problem) {
      out.problems.push(problem)
      continue
    }
    if (block.metric === 'floors' && block.dates.length) hasFloors = true
    block.dates.forEach((date, i) => {
      const day = date.slice(0, 10)
      if (day === cutOff) return
      const value = block.values[i]! * block.scale
      byDay.set(day, { ...byDay.get(day), date: day, [block.metric]: block.metric === 'distanceKm' ? Math.round(value * 1000) / 1000 : value })
    })
  }

  for (const record of byDay.values()) {
    // Health leaves out days without any stairs. They count as zero, or the average would be too high.
    if (hasFloors && record.steps !== undefined) record.floors ??= 0
    if (out.savedAt && record.date >= out.savedAt.slice(0, 10)) record.inProgress = true
  }

  if (strayLines) out.problems.push(`${counted(strayLines, 'line')} could not be read. ${ISO_HINT}`)
  out.days = [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date))
  // An empty year file means a year without steps, such as one before the first iPhone. Any other empty file is a problem.
  if (!out.days.length && !out.problems.length && !WHOLE_YEAR.test(name)) out.problems.push('No Health data inside. The iPhone may have been locked when it was saved.')
  return out
}

/** A track from another app can also have an empty position, or one in words. */
const validPosition = (lat?: unknown, lon?: unknown): lat is number =>
  typeof lat === 'number' && typeof lon === 'number' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)

export function makePoint(time: string, day: string, lat: number, lon: number, source: PointSource, city?: string): PlacePoint {
  return { key: `${time}|${lat.toFixed(5)}|${lon.toFixed(5)}`, time, day, lat, lon, source, ...(city ? { city } : {}) }
}

/** Extras are written with their name in front, such as "weather 12°C Cloudy", so their order does not matter. */
const EXTRA = /^(weather|battery|song|event)\s*:?\s+(.+)$/i

function readExtras(fields: string[]) {
  const extras: Pick<PlacePoint, 'weather' | 'battery' | 'song' | 'event'> = {}
  for (const field of fields) {
    const m = field.match(EXTRA)
    if (m) extras[m[1]!.toLowerCase() as keyof typeof extras] = m[2]
  }
  return extras
}

/** One place per line: date | latitude | longitude | city, then any extras. Only the first three are required. */
export function parsePlaces(text: string, source: 'log' | 'photo'): ParsedFile {
  const out = empty(source === 'log' ? 'location' : 'photos')
  let badDates = 0
  let badLines = 0
  let placeless = 0
  const photos = new Map<string, string>()
  // Without Make New Line, Shortcuts appends each save right behind the one before. A date with a time only starts a line.
  for (const line of linesOf(text.replace(/([^\n])(?=\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/g, '$1\n'))) {
    const [time = '', latText = '', lonText = '', ...more] = line.split('|').map(part => part.trim())
    if (source === 'photo' && isIsoDate(time)) photos.set(`${time}|${latText}|${lonText}`, time)
    // Photos often have no location, such as one that someone sent, so their lines are complete without it.
    if (source === 'photo' && !latText && !lonText && isIsoDate(time)) {
      placeless++
      continue
    }
    const city = more[0] && !EXTRA.test(more[0]) ? more[0] : undefined
    const lat = parseNumber(latText, 'decimal')
    const lon = parseNumber(lonText, 'decimal')
    if (!validPosition(lat, lon)) badLines++
    else if (!isIsoDate(time)) badDates++
    else out.points.push({ ...makePoint(time, time.slice(0, 10), lat, lon!, source, city), ...readExtras(more) })
  }
  if (photos.size) out.photos = { count: photos.size, ...reached([...photos.values()]) }
  // Not one location in the whole file can mean that the shortcut doesn't hand them over. With a few photos it can be chance.
  if (placeless && !out.points.length) out.problems.push(`${photos.size === 1 ? 'The only photo here has no location.' : `None of the ${photos.size} photos here has a location.`} If that cannot be right, check in the shortcut that latitude and longitude come from the location of the photo.`)
  if (badDates) out.problems.push(`${counted(badDates, 'save has a date', 'saves have dates')} that could not be read. ${ISO_HINT}`)
  if (badLines) out.problems.push(`${badLines} ${badLines === 1 ? 'line has' : 'lines have'} no usable position and ${badLines === 1 ? 'was' : 'were'} skipped.`)
  return out
}

/**
 * Up to which day a file of photos goes. A shortcut that goes through a year of photos can stop halfway, and then this is
 * the day to go on from. It is only known when the photos came in order, the oldest first. Otherwise nobody can tell what
 * is missing. A camera with a wrong clock can be ahead of today, and that is no day to go on from.
 */
function reached(times: string[]): { upTo?: DayKey } {
  const today = toDayKey(new Date())
  const known = times.filter(time => time.slice(0, 10) <= today)
  const isInOrder = known.every((time, i) => !i || Date.parse(time) >= Date.parse(known[i - 1]!))
  return known.length && isInOrder ? { upTo: known.map(time => time.slice(0, 10)).sort().at(-1) } : {}
}

/** Short and long unit names, so an unknown one is reported instead of being counted wrongly. */
const UNIT_SECONDS: [RegExp, number][] = [
  [/^(?:h|hrs?|hours?|std)$/i, 3600],
  [/^(?:m|mins?|minutes?)$/i, 60],
  [/^(?:s|secs?|seconds?|sek)$/i, 1],
]

/**
 * The version of the reader. Raise it whenever reading or storing a file gives something different, as the tidy app
 * names, the year files of steps and the events of places did, so the next load reads every file again instead of
 * skipping the ones that haven't changed.
 */
export const READER = 7

/** Marks that set the direction of text. They can't be seen, and Apple puts one before some app names. */
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g
/** Parts of iOS that the Screen Time action lists like apps, though no one opens them. Add others as they show up. */
const SYSTEM = new Set(['User Authentication', 'CoreServicesUIAgent', 'Setup'])
/** The call screen is part of the Phone app. */
const PART_OF = new Map([['InCallService', 'Phone']])

/** The name an app's time counts under, or none for a part of iOS. */
function appName(written: string) {
  const name = written.replace(INVISIBLE, '').trim()
  return SYSTEM.has(name) ? undefined : (PART_OF.get(name) ?? name)
}

/**
 * One app per line, as the Screen Time action writes it: "Safari (1h 35m)". The day comes from the file name.
 * A line such as "hour 8" starts the apps used between 8:00 and 9:00.
 */
export function parseScreenTime(text: string, name: string): ParsedFile {
  const out = empty('screentime')
  const date = name.match(/\d{4}-\d{2}-\d{2}/)?.[0]
  if (!date || !isIsoDate(date)) {
    out.problems.push('The file name has no date that can be used. It should look like screentime-2026-12-15.txt.')
    return out
  }
  const byApp = new Map<string, number>()
  const byHour = new Map<string, number[]>()
  let hour: number | undefined
  let unread = 0
  let isTooMuch = false
  for (const line of linesOf(text)) {
    const header = line.match(/^hour\s+(\d{1,2})(?::00)?$/i)
    if (header && Number(header[1]) < 24) {
      hour = Number(header[1])
      continue
    }
    const m = line.match(/^(.*\S)\s*\(([^()]*)\)$/)
    let seconds = 0
    for (const [, amount, unit = ''] of (m?.[2] ?? '').matchAll(/(?<!\d)(\d{1,6}) ?([a-z]+)/gi)) {
      seconds += Number(amount) * (UNIT_SECONDS.find(([name]) => name.test(unit))?.[1] ?? NaN)
    }
    if (!m || !seconds) {
      unread++
      continue
    }
    if (hour !== undefined && seconds > 3600) isTooMuch = true
    const app = appName(m[1]!)
    if (!app) continue
    byApp.set(app, (byApp.get(app) ?? 0) + seconds)
    if (hour !== undefined) {
      const hours = byHour.get(app) ?? Array<number>(24).fill(0)
      hours[hour]! += seconds
      byHour.set(app, hours)
    }
  }
  // Shortcuts that looked up the whole day for each hour would make 76 hours out of three.
  if (isTooMuch) {
    out.problems.push('An hour here has more than 60 minutes of one app, so this file was not used. Check in the shortcut that each hour is looked up on its own.')
    return out
  }
  if (unread) out.problems.push(`${counted(unread, 'line')} could not be read as an app with a time, such as “Safari (1h 35m)”.`)
  out.screen = [...byApp].map(([app, seconds]): ScreenRecord => ({ date, app, seconds, ...(byHour.has(app) ? { byHour: byHour.get(app) } : {}) }))
  return out
}

/** One event per line: start | end | title. The first line can say when the file was saved. */
export function parseCalendar(text: string): ParsedFile {
  const out = empty('calendar')
  let unread = 0
  for (const line of linesOf(text)) {
    const saved = line.match(/^saved:?\s+(\S+)/i)
    if (saved && !line.includes('|')) {
      if (isIsoDate(saved[1]!)) out.savedAt = saved[1]!
      else unread++
      continue
    }
    const [start = '', end = '', ...title] = line.split('|').map(part => part.trim())
    if (!isIsoDate(start) || !isIsoDate(end)) {
      unread++
      continue
    }
    const hours = (Date.parse(end) - Date.parse(start)) / 3_600_000
    out.events.push({
      key: `${start}|${end}|${title.join(' | ')}`,
      day: start.slice(0, 10),
      start,
      end,
      title: title.join(' | ') || 'Untitled event',
      allDay: start.length === 10 || (/[T ]00:00/.test(start) && hours > 23),
      savedAt: '',
    })
  }
  out.events = out.events.map((e): CalendarEvent => ({ ...e, savedAt: out.savedAt ?? '' }))
  if (unread) out.problems.push(`${counted(unread, 'line')} could not be read as an event. ${ISO_HINT}`)
  return out
}

const EARTH_KM = 6371
const rad = (deg: number) => (deg * Math.PI) / 180

export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number) {
  const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLon - aLon) / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** GeoJSON tracks, such as the daily files from Overland. Thinned, because raw tracks hold a point per second. */
export function parseTrack(text: string): ParsedFile {
  const out = empty('track')
  let data: { features?: unknown; locations?: unknown }
  try {
    data = JSON.parse(text)
  } catch {
    out.problems.push('This file is damaged or has not finished syncing.')
    return out
  }
  const features = (Array.isArray(data?.features) ? data.features : Array.isArray(data?.locations) ? data.locations : []) as {
    geometry?: { type?: string; coordinates?: number[] }
    properties?: { timestamp?: string }
  }[]
  let last: { at: number; lat: number; lon: number } | undefined
  for (const f of features) {
    const [lon, lat] = f?.geometry?.type === 'Point' ? (f.geometry.coordinates ?? []) : []
    const time = f?.properties?.timestamp
    const at = time ? Date.parse(time) : NaN
    if (!validPosition(lat, lon) || !Number.isFinite(at)) continue
    if (last && at - last.at < 600_000 && distanceKm(last.lat, last.lon, lat, lon!) < 0.25) continue
    last = { at, lat, lon: lon! }
    out.points.push(makePoint(time!, toDayKey(new Date(at)), lat, lon!, 'track'))
  }
  if (!out.points.length) out.problems.push('No positions found inside.')
  return out
}

export function parseFile(name: string, text: string): ParsedFile {
  const kind = fileKind(name)
  switch (kind) {
    case 'health': return parseHealth(text, name)
    case 'location': return parsePlaces(text, 'log')
    case 'photos': return parsePlaces(text, 'photo')
    case 'screentime': return parseScreenTime(text, name)
    case 'calendar': return parseCalendar(text)
    case 'track': return parseTrack(text)
    case 'backup': return { ...empty('backup'), ...parseBackup(text) }
    default: return empty('unknown')
  }
}
