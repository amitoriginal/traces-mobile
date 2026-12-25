/** A calendar day in the phone's local time, written YYYY-MM-DD. */
export type DayKey = string

export interface DayRecord {
  date: DayKey
  steps?: number
  distanceKm?: number
  floors?: number
  /** Every save so far was made on this day itself, so its totals are not final. */
  inProgress?: true
}

export type PointSource = 'log' | 'photo' | 'track'

export interface PlacePoint {
  /** Unique per moment and position, so loading the same file twice adds nothing. */
  key: string
  time: string
  day: DayKey
  lat: number
  lon: number
  city?: string
  source: PointSource
  /** Extras that a save can carry at the end of its line. */
  weather?: string
  battery?: string
  song?: string
  /** What happened, in the words another shortcut handed on, such as "sleep" or "Car connected". */
  event?: string
}

export interface CalendarEvent {
  key: string
  day: DayKey
  start: string
  end: string
  title: string
  allDay: boolean
  /** When the file it came from was written, so an older file never replaces a newer one. */
  savedAt: string
}

export interface ScreenRecord {
  date: DayKey
  app: string
  seconds: number
  /** Seconds for each hour of the day, when the shortcut saves hour by hour. */
  byHour?: number[]
}

export type FileKind = 'health' | 'location' | 'photos' | 'screentime' | 'calendar' | 'track' | 'backup' | 'unknown'

/** What one file contained, in the form the rest of the app uses. */
export interface ParsedFile {
  kind: FileKind
  days: DayRecord[]
  points: PlacePoint[]
  screen: ScreenRecord[]
  events: CalendarEvent[]
  /** What the person entered in the app, from a backup file. */
  backup?: Backup
  savedAt?: string
  /** How many different photos a file has, also without a location, and up to which day it goes, if that is known. */
  photos?: { count: number; upTo?: DayKey }
  problems: string[]
}

/** A short record of each loaded file, shown on the Data screen. */
export interface FileNote {
  name: string
  kind: FileKind
  found: string
  problems: string[]
  /** The file's size and last change when it was read, and the reader that read it, so an unchanged file can be skipped. */
  size?: number
  modified?: number
  reader?: number
}

/** What a single place is to the person. Only they can know it, so it comes from them, like its name. */
export type PlaceKind = 'home' | 'work' | 'family' | 'friends' | 'sport'

/** A name the person gave to an area or to a single place. A single place can also have a kind. */
export interface AreaName {
  id: string
  lat: number
  lon: number
  name: string
  kind?: PlaceKind
}

/** Why a day was unusual. Marked days are left out of comparisons, because they would blur them. */
export type DayMark = 'holiday' | 'leave' | 'sick'

/** What the person wrote about a day, and how they marked it. */
export interface DayNote {
  day: DayKey
  note?: string
  mark?: DayMark
}

/** A name for a trip. It is kept with one of the trip's days, because the trip itself is found again from the saves. */
export interface TripName {
  day: DayKey
  name: string
}

/** Everything the person entered in the app, as opposed to what came from files. */
export interface Entries {
  home?: { lat: number; lon: number }
  areaNames: AreaName[]
  spotNames: AreaName[]
  dayNotes: DayNote[]
  tripNames: TripName[]
}

/** The entries as saved in a backup file, and when that was. */
export interface Backup extends Entries {
  savedAt: string
}

export interface Dataset extends Entries {
  isSample: boolean
  days: DayRecord[]
  points: PlacePoint[]
  screen: ScreenRecord[]
  events: CalendarEvent[]
  /** When the newest Health file was written on the phone. */
  savedAt?: string
}
