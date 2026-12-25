import { listed } from '../ui/format'
import { isIsoDate } from './dates'
import { counted } from '../ui/format'
import type { AreaName, Backup, DayMark, DayNote, Entries, PlaceKind, TripName } from './types'

/** Written into every backup, so a file from another app is never taken for one. */
const MARKER = 'Traces'
/** The app's name until 21 December 2026. Backups saved before then carry it, and still count. */
const OLD_MARKERS = ['My Dashboard']
const VERSION = 1
export const NAME_LENGTH = 60
export const NOTE_LENGTH = 500

export const KIND_NAMES: Record<PlaceKind, string> = { home: 'Home', work: 'Work', family: 'Family', friends: 'Friends', sport: 'Sport' }
/** How time at each kind of place is called in a week. */
export const KIND_TIME: Record<PlaceKind, string> = { home: 'At home', work: 'At work', family: 'With family', friends: 'With friends', sport: 'Sport' }
export const KINDS = Object.keys(KIND_NAMES) as PlaceKind[]

/**
 * The name a place gets when its kind is picked. A place without a name is called by its kind, and a name that only says
 * the old kind follows to the new one. Any other name stays. Empty means that the place has no name.
 */
export function nameWithKind(name: string, before: PlaceKind | undefined, after: PlaceKind | undefined) {
  const saysKind = before !== undefined && name.toLowerCase() === KIND_NAMES[before].toLowerCase()
  return after && (!name || saysKind) ? KIND_NAMES[after] : name
}

/** The kind of a place, unless its name already says it. */
export const kindBeside = ({ name, kind }: { name: string; kind?: PlaceKind }) =>
  kind && KIND_NAMES[kind].toLowerCase() !== name.toLowerCase() ? KIND_NAMES[kind] : undefined

export const MARK_NAMES: Record<DayMark, string> = { holiday: 'Holiday', leave: 'Leave', sick: 'Sick' }
export const MARKS = Object.keys(MARK_NAMES) as DayMark[]

export const noEntries = (): Entries => ({ areaNames: [], spotNames: [], dayNotes: [], tripNames: [] })

/** Each name, note and mark counts once, and so does the home city. */
export function countEntries(e: Entries) {
  const notes = e.dayNotes.filter(d => d.note).length
  const marks = e.dayNotes.filter(d => d.mark).length
  return e.spotNames.length + e.areaNames.length + (e.home ? 1 : 0) + notes + marks + e.tripNames.length
}

/** The entries in words, such as "4 place names, your home city and 2 notes". */
export function describeEntries(e: Entries) {
  const notes = e.dayNotes.filter(d => d.note).length
  const marks = e.dayNotes.filter(d => d.mark).length
  return listed([
    e.spotNames.length > 0 && counted(e.spotNames.length, 'place name'),
    e.areaNames.length > 0 && counted(e.areaNames.length, 'area name'),
    e.home && 'your home city',
    notes > 0 && counted(notes, 'note'),
    marks > 0 && counted(marks, 'marked day'),
    e.tripNames.length > 0 && counted(e.tripNames.length, 'trip name'),
  ].filter(t => typeof t === 'string'))
}

/** The backup as a file. Plain JSON, so it can be read and checked in any text app. */
export function toBackupText(e: Entries, savedAt: string) {
  const backup = {
    backup: MARKER,
    version: VERSION,
    savedAt,
    ...(e.home ? { home: e.home } : {}),
    places: e.spotNames,
    areas: e.areaNames,
    days: e.dayNotes,
    trips: e.tripNames,
  }
  return `${JSON.stringify(backup, null, 1)}\n`
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isPosition = (v: Record<string, unknown>) =>
  typeof v.lat === 'number' && typeof v.lon === 'number' && Math.abs(v.lat) <= 90 && Math.abs(v.lon) <= 180
const isText = (v: unknown, most: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= most
const isDay = (v: unknown): v is string => typeof v === 'string' && v.length === 10 && isIsoDate(v)

function readName(v: unknown, withKind: boolean): AreaName | undefined {
  if (!isObject(v) || !isPosition(v) || !isText(v.id, 40) || !isText(v.name, NAME_LENGTH)) return undefined
  const kind = withKind && KINDS.includes(v.kind as PlaceKind) ? (v.kind as PlaceKind) : undefined
  return { id: v.id, lat: v.lat as number, lon: v.lon as number, name: v.name.trim(), ...(kind ? { kind } : {}) }
}

function readDay(v: unknown): DayNote | undefined {
  if (!isObject(v) || !isDay(v.day)) return undefined
  const note = isText(v.note, NOTE_LENGTH) ? v.note.trim() : undefined
  const mark = MARKS.includes(v.mark as DayMark) ? (v.mark as DayMark) : undefined
  return note || mark ? { day: v.day, ...(note ? { note } : {}), ...(mark ? { mark } : {}) } : undefined
}

const readTrip = (v: unknown): TripName | undefined =>
  isObject(v) && isDay(v.day) && isText(v.name, NAME_LENGTH) ? { day: v.day, name: v.name.trim() } : undefined

/** Reads a backup. What cannot be read is counted and reported, never dropped without a word. */
export function parseBackup(text: string): { backup?: Backup; problems: string[] } {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return { problems: ['This backup is damaged, so it was not used. Save a new one under Names and notes in the Data tab.'] }
  }
  if (!isObject(raw) || (raw.backup !== MARKER && !OLD_MARKERS.includes(raw.backup as string)) || typeof raw.savedAt !== 'string' || Number.isNaN(Date.parse(raw.savedAt))) {
    return { problems: ['This file is not a backup from this app, so it was not used.'] }
  }
  if (typeof raw.version !== 'number' || raw.version > VERSION) {
    return { problems: ['This backup comes from a newer version of Traces. Update Traces under About Traces in the Data tab, then load the folder again.'] }
  }
  let skipped = 0
  const all = <T>(list: unknown, read: (v: unknown) => T | undefined): T[] => {
    if (!Array.isArray(list)) return []
    const found = list.map(read)
    skipped += found.filter(f => f === undefined).length
    return found.filter(f => f !== undefined)
  }
  const home = isObject(raw.home) && isPosition(raw.home) ? { lat: raw.home.lat as number, lon: raw.home.lon as number } : undefined
  const backup: Backup = {
    savedAt: raw.savedAt,
    ...(home ? { home } : {}),
    spotNames: all(raw.places, v => readName(v, true)),
    areaNames: all(raw.areas, v => readName(v, false)),
    dayNotes: all(raw.days, readDay),
    tripNames: all(raw.trips, readTrip),
    // Backups from 23 and 24 December 2026 can also have `hidden`, for an option that is gone. It is left alone.
  }
  return { backup, problems: skipped ? [`${counted(skipped, 'entry', 'entries')} could not be read and ${skipped === 1 ? 'was' : 'were'} skipped.`] : [] }
}
