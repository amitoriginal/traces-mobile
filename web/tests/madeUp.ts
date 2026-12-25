import type { NameNear } from '../src/data/cityNames'
import { addDays, formatDay } from '../src/data/dates'
import { parsePlaces } from '../src/data/parse'
import type { Dataset, DayKey, PlacePoint } from '../src/data/types'
import { buildModel } from '../src/model'
import { onThisDay } from '../src/stats/onThisDay'

/** A made-up person who lives in Vienna, and the short ways to write down their days. */
export const VIENNA = '48.2082 | 16.3738 | Vienna'
export const OFFICE = '48.2300 | 16.4100 | Vienna'
export const GRAZ = '47.0707 | 15.4395 | Graz'
export const SALZBURG = '47.8095 | 13.0550 | Salzburg'
export const HOME = { id: 'h', lat: 48.2082, lon: 16.3738, name: 'Home', kind: 'home' as const }
export const WORK = { id: 'o', lat: 48.23, lon: 16.41, name: 'Office', kind: 'work' as const }
export const MORNING_NOON_NIGHT = ['09', '15', '21']

export const dataset = (part: Partial<Dataset>): Dataset => ({
  isSample: false, days: [], points: [], screen: [], events: [], areaNames: [], spotNames: [], dayNotes: [], tripNames: [], ...part,
  ...(part.points ? { points: [...part.points].sort((a, b) => a.time.localeCompare(b.time)) } : {}),
})
/** So many days in a row, with what each of them holds. */
export const run = <T>(from: DayKey, count: number, make: (day: DayKey, i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(addDays(from, i), i))
export const saves = (...lines: string[]): PlacePoint[] => parsePlaces(lines.join('\n'), 'log').points
/** The way someone took, as another app recorded it. */
export const track = (...lines: string[]): PlacePoint[] => parsePlaces(lines.join('\n'), 'log').points.map(p => ({ ...p, source: 'track' }))
export const photos = (...lines: string[]): PlacePoint[] => parsePlaces(lines.join('\n'), 'photo').points
/** Saves at one place, at hours such as 09 or 17:30. */
export const at = (day: DayKey, hours: string[], place: string) => hours.map(h => `${day}T${h.includes(':') ? h : `${h}:00`}:00Z | ${place}`)
/** So many photos at one place, seconds apart. */
export const shot = (day: DayKey, count: number, place = VIENNA) => run(day, count, (_, i) => `${day}T12:00:${10 + i}Z | ${place}`)
/** A save with a word from another shortcut, such as "sleep". */
export const said = (day: DayKey, time: string, event: string, zone = 'Z') => `${day}T${time}:00${zone} | ${VIENNA} | battery 64 | charger No | focus  | event ${event}`
export const date = (day: DayKey) => formatDay(day, { day: 'numeric', month: 'short' })

export const modelOf = (part: Partial<Dataset>, nameNear?: NameNear) => buildModel(dataset(part), 'all', nameNear)!
/** On the screen, a number and its unit never part, as in "8h 59m". A test reads better with a normal space. */
export const plain = (text: string) => text.replaceAll('\u00a0', ' ')
/** What made each day different, by day, as the title and the number behind it. */
export const stars = (part: Partial<Dataset>): Record<DayKey, string[]> => Object.fromEntries(modelOf(part).diary().map(d => [d.day, d.specials.map(s => plain(s.detail ? `${s.title} | ${s.detail}` : s.title))]))
export const memories = (part: Partial<Dataset>, day: DayKey) => onThisDay(modelOf(part).diary(), day)
