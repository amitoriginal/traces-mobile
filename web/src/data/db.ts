import Dexie, { type Table } from 'dexie'
import { AREA_KM } from '../stats/areas'
import { SPOT_KM } from '../stats/spots'
import { counted } from '../ui/format'
import { addDays, formatDay } from './dates'
import { mergeDays, mergeEvents, mergePhotos } from './merge'
import { distanceKm, fileKind, parseFile, READER } from './parse'
import { countEntries, describeEntries } from './entries'
import type { AreaName, Backup, CalendarEvent, Dataset, DayKey, DayMark, DayNote, DayRecord, Entries, FileNote, PlaceKind, PlacePoint, ScreenRecord, TripName } from './types'

const MAX_FILE_BYTES = 40_000_000
/** So many files are read at the same time. One after the other, a large folder takes about four times as long. */
const AT_ONCE = 16

/** All screen time of a day in one record, the apps by name. With one for each app, ten years are 77,000 records, and reading them takes seconds. */
interface ScreenDay { date: DayKey; apps: Omit<ScreenRecord, 'date'>[] }

const dayOfScreen = (records: ScreenRecord[]): ScreenDay => ({
  date: records[0]!.date,
  apps: records.map(({ app, seconds, byHour }) => ({ app, seconds, ...(byHour ? { byHour } : {}) })).sort((a, b) => (a.app < b.app ? -1 : 1)),
})

class TracesDb extends Dexie {
  days!: Table<DayRecord, string>
  points!: Table<PlacePoint, string>
  screenDays!: Table<ScreenDay, string>
  files!: Table<FileNote, string>
  events!: Table<CalendarEvent, string>
  areaNames!: Table<AreaName, string>
  spotNames!: Table<AreaName, string>
  dayNotes!: Table<DayNote, string>
  tripNames!: Table<TripName, string>
  meta!: Table<{ key: string; value: string }, string>

  constructor() {
    // The app was called My Dashboard until 21 December 2026. It moved to a new address then, so it starts afresh here.
    // Without the library's own copy of all it reads, which would hold everything twice and copy it each time.
    super('traces', { cache: 'disabled' })
    this.version(1).stores({
      days: 'date',
      points: 'key, day',
      screen: '[date+app], date',
      files: 'name',
      areaNames: 'id',
      meta: 'key',
    })
    this.version(2).stores({ events: 'key, day', spotNames: 'id' })
    this.version(3).stores({ dayNotes: 'day', tripNames: 'day' })
    this.version(4).stores({ hidden: 'id' })
    // Days and places could be hidden from On this day for one day. The owner dropped that, so its table goes as well.
    this.version(5).stores({ hidden: null })
    // Until then, the table screen had a record for each app and day.
    this.version(6).stores({ screenDays: 'date' }).upgrade(async change => {
      const byDay = Map.groupBy(await change.table<ScreenRecord>('screen').toArray(), r => r.date)
      // An hour can't hold more than 60 minutes of an app. Files that say so are refused by now, so what they left goes as well.
      const right = [...byDay.values()].map(dayOfScreen).filter(day => !day.apps.some(app => app.byHour?.some(seconds => seconds > 3600)))
      await change.table<ScreenDay>('screenDays').bulkPut(right)
    })
    this.version(7).stores({ screen: null })
  }
}

export const db = new TracesDb()

export interface LoadResult {
  filesRead: number
  daysFound: number
  placesAdded: number
  photosAdded: number
  screenDays: number
  eventsFound: number
  /** A backup in the folder, whether it was used, and whether the entries on this device stayed next to it. */
  backup?: { used: boolean; joined: boolean; savedAt: string; entries: string }
  /** Files of Traces among those that were picked. */
  ours: number
  /** Files that were read before and haven't changed since, so they were left alone. */
  skipped: number
  /** What is wrong with a file, as far as it wasn't said before. The page Loaded files has all of it. */
  problems: { name: string; text: string }[]
}

/** How far a load has come: files looked at so far, of all picked, and whether what was found is being stored. */
export interface LoadProgress { done: number; total: number; storing: boolean }

type ReadableFile = Pick<File, 'name' | 'size' | 'text'> & { lastModified?: number }

/** Compares moments, not text, because the phone's time zone can change between saves. */
const isLater = (a: string, b: string) => !b || Date.parse(a) > Date.parse(b)

/**
 * What is in a file, or nothing when it can't be opened. Safari's engine refuses about every second file whose last change
 * lies on a full second, and hands it over when it is asked again.
 */
async function textOf(file: ReadableFile): Promise<string | undefined> {
  for (let tries = 0; tries < 20; tries++) {
    try {
      return await file.text()
    } catch {
      // Asked again.
    }
  }
  return undefined
}

/**
 * Reads the files the person picked and adds them to what is already stored. Nothing leaves the phone.
 *
 * A file read before is skipped when its size and the moment of its last change are the same, and the reader too. Every save
 * changes one of the two, so an updated file is always read. One that could not be opened has no reader and is tried again.
 * A browser that gives no moment of change gets every file read, and so does `again`, the button Read all files again.
 *
 * `whole` means the person picked a whole folder, so a file read before that isn't in it any more was deleted there. Its
 * note goes, so Loaded files stops listing it. What it added stays, as with any file.
 */
export async function loadFiles(files: ReadableFile[], { again = false, whole = false, onProgress }: { again?: boolean; whole?: boolean; onProgress?: (progress: LoadProgress) => void } = {}): Promise<LoadResult> {
  // Tells the page how far it has come, a few times a second, so a long load is seen to move.
  let told = 0
  const tell = (done: number, storing = false) => {
    if (!storing && done > 0 && done < files.length && Date.now() - told < 100) return
    told = Date.now()
    onProgress?.({ done, total: files.length, storing })
  }
  const result: LoadResult = { ours: 0, filesRead: 0, daysFound: 0, placesAdded: 0, photosAdded: 0, screenDays: 0, eventsFound: 0, skipped: 0, problems: [] }
  const readBefore = new Map(again ? [] : (await db.files.toArray()).map(note => [note.name, note]))
  const days: DayRecord[] = []
  const points = new Map<string, PlacePoint>()
  const screenByDay = new Map<string, ScreenRecord[]>()
  const eventFiles: CalendarEvent[][] = []
  const notes: FileNote[] = []
  let savedAt = ''
  let backup: Backup | undefined

  const isUnchanged = (file: ReadableFile, before?: FileNote) => before !== undefined && Boolean(file.lastModified) && before.modified === file.lastModified && before.size === file.size
  // The file that changed last comes last. So when two of them hold the same day, as after Keep Both, the newer one counts.
  const inOrder = files.filter(file => fileKind(file.name) !== 'unknown').sort((a, b) => (a.lastModified ?? 0) - (b.lastModified ?? 0))
  const toRead = inOrder.filter(file => {
    const before = readBefore.get(file.name)
    return !isUnchanged(file, before) || before!.reader !== READER
  })
  result.ours = inOrder.length
  result.skipped = inOrder.length - toRead.length

  for (let first = 0; first < toRead.length; first += AT_ONCE) {
    tell(files.length - toRead.length + first)
    const group = toRead.slice(first, first + AT_ONCE)
    const texts = await Promise.all(group.map(file => (file.size > MAX_FILE_BYTES ? undefined : textOf(file))))
    for (const [i, file] of group.entries()) {
      const note: FileNote = { name: file.name, kind: fileKind(file.name), found: 'Nothing', problems: [], size: file.size, ...(file.lastModified ? { modified: file.lastModified } : {}) }
      notes.push(note)
      const text = texts[i]
      if (text === undefined) {
        note.problems.push(file.size > MAX_FILE_BYTES ? 'This file is too large to read here (over 40 MB).' : 'This file could not be opened. It may still be syncing from iCloud.')
      } else {
        const parsed = parseFile(file.name, text)
        note.reader = READER
        result.filesRead++
        days.push(...parsed.days)
        // Two shortcuts can save in the same second at the same place, and only one of them has something to tell.
        parsed.points.forEach(p => points.set(p.key, { ...points.get(p.key), ...p }))
        if (parsed.screen[0]) screenByDay.set(parsed.screen[0].date, parsed.screen)
        if (parsed.events.length) eventFiles.push(parsed.events)
        if (parsed.kind === 'health' && parsed.savedAt && isLater(parsed.savedAt, savedAt)) savedAt = parsed.savedAt
        note.problems = parsed.problems
        if (parsed.days.length) note.found = counted(parsed.days.length, 'day')
        if (parsed.points.length) note.found = counted(parsed.points.length, 'save')
        // The date stays on one line where the list is narrow.
        if (parsed.photos) note.found = `${counted(parsed.photos.count, 'photo')}${parsed.photos.upTo ? `, up to ${formatDay(parsed.photos.upTo, { day: 'numeric', month: 'short', year: 'numeric' }).replaceAll(' ', '\u00a0')}` : ''}`
        if (parsed.screen.length) note.found = counted(parsed.screen.length, 'app')
        if (parsed.events.length) note.found = counted(parsed.events.length, 'event')
        if (parsed.backup) {
          note.found = counted(countEntries(parsed.backup), 'entry', 'entries')
          // Saving the backup again may have kept both copies, so the newest one counts.
          if (!backup || isLater(parsed.backup.savedAt, backup.savedAt)) backup = parsed.backup
        }
      }
      // Some problems stay for good, such as an empty file from a locked phone. Said again on every load, they would hide a new one.
      const before = readBefore.get(file.name)
      if (!isUnchanged(file, before) || before!.problems.join() !== note.problems.join()) note.problems.forEach(problem => result.problems.push({ name: file.name, text: problem }))
    }
  }

  tell(files.length)
  tell(files.length, true)
  await db.transaction('rw', [db.days, db.points, db.screenDays, db.events, db.files, db.meta, ...ENTRY_TABLES()], async () => {
    const known = await db.days.bulkGet([...new Set(days.map(d => d.date))])
    const merged = mergeDays(known.filter(d => d !== undefined), days)
    await db.days.bulkPut(merged)
    result.daysFound = merged.length

    const before = await db.points.count()
    const found = Map.groupBy(points.values(), p => (p.source === 'photo' ? 'photos' : 'saves'))
    const photos = found.get('photos') ?? []
    if (photos.length) {
      // One day more at both ends, because in another time zone a photo can belong to the day before or after.
      const days = photos.map(p => p.day).sort()
      const stored = await db.points.where('day').between(addDays(days[0]!, -1), addDays(days.at(-1)!, 1), true, true).filter(p => p.source === 'photo').toArray()
      const merged = mergePhotos(stored, photos)
      await db.points.bulkDelete(merged.gone)
      await db.points.bulkPut(merged.photos)
    }
    const withPhotos = await db.points.count()
    result.photosAdded = Math.max(0, withPhotos - before)
    await db.points.bulkPut(found.get('saves') ?? [])
    result.placesAdded = await db.points.count() - withPhotos

    // A Screen Time file is the whole day, so a new copy replaces that day instead of adding to it.
    await db.screenDays.bulkPut([...screenByDay.values()].map(dayOfScreen))
    result.screenDays = screenByDay.size

    if (eventFiles.length) {
      const days = eventFiles.flat().flatMap(e => [e.day, e.savedAt.slice(0, 10)]).filter(Boolean).sort()
      const stored = await db.events.where('day').between(days[0], days.at(-1), true, true).toArray()
      const events = mergeEvents(stored, eventFiles)
      await db.events.bulkDelete(stored.map(e => e.key))
      await db.events.bulkPut(events)
      result.eventsFound = events.length
    }

    await db.files.bulkPut(notes)
    // A folder without a single file of Traces is another folder, and says nothing about what was deleted from this one.
    if (whole && result.ours) {
      const inFolder = new Set(files.map(f => f.name))
      const gone = await db.files.filter(note => !inFolder.has(note.name)).toArray()
      await db.files.bulkDelete(gone.map(note => note.name))
      // What they brought stays, but no folder could bring it back. The question before deleting has to say so.
      if (gone.some(note => note.kind !== 'backup' && note.found !== 'Nothing')) await db.meta.put({ key: 'filesGone', value: 'yes' })
      // Only a whole folder shows what the shortcuts have saved until now.
      await db.meta.put({ key: 'loadedAt', value: new Date().toISOString() })
    }
    const previous = (await db.meta.get('savedAt'))?.value ?? ''
    if (savedAt && isLater(savedAt, previous)) await db.meta.put({ key: 'savedAt', value: savedAt })
    if (backup) {
      const changedAt = (await db.meta.get('entriesChangedAt'))?.value ?? ''
      // The last backup that this app saved or used. When that very one lies in the folder, there is nothing to say: it is in
      // place, and if something changed since, the Data tab asks for a new one.
      const known = (await db.meta.get('backupSavedAt'))?.value ?? ''
      if (isLater(backup.savedAt, known)) {
        // It has something that was never here, as on a new phone or after using the app in two places. What was entered here
        // since the last backup is in none, so it stays. Where both have something, the later one counts.
        const here = await readEntries()
        const joined = countEntries(here) > 0 && (!known || isLater(changedAt, known))
        const isHereLater = changedAt !== '' && isLater(changedAt, backup.savedAt)
        await restore(joined ? { ...(isHereLater ? join(backup, here) : join(here, backup)), savedAt: backup.savedAt } : backup)
        // No backup has both yet, so the app has to ask for one.
        if (joined) await touch()
        result.backup = { used: true, joined, savedAt: backup.savedAt, entries: describeEntries(backup) }
      } else if (isLater(known, backup.savedAt)) result.backup = { used: false, joined: false, savedAt: backup.savedAt, entries: describeEntries(backup) }
    }
  })

  // Asks the browser to keep this data. Home Screen web apps normally get a yes without a prompt.
  if (result.filesRead && typeof navigator !== 'undefined') await navigator.storage?.persist?.().catch(() => false)
  return result
}

/** The tables that hold what the person entered, as opposed to what came from files. */
const ENTRY_TABLES = () => [db.areaNames, db.spotNames, db.dayNotes, db.tripNames]

/**
 * Remembers when the entries last changed, so an older backup never undoes a newer change. Always later than the last backup,
 * which can come from a time when the clock was ahead.
 */
const touch = async () => {
  const backup = Date.parse((await db.meta.get('backupSavedAt'))?.value ?? '') || 0
  await db.meta.put({ key: 'entriesChangedAt', value: new Date(Math.max(Date.now(), backup + 1)).toISOString() })
}

/** Saves a name for an area and drops older names for it, whose position may have shifted a little since. */
type Position = Pick<AreaName, 'id' | 'lat' | 'lon'>

async function rename(table: Table<AreaName, string>, radiusKm: number, { id, lat, lon }: Position, name: string, kind?: PlaceKind) {
  await db.transaction('rw', table, db.meta, async () => {
    await table.filter(old => distanceKm(old.lat, old.lon, lat, lon) <= radiusKm).delete()
    if (name) await table.put({ id, lat, lon, name, ...(kind ? { kind } : {}) })
    await touch()
  })
}

export const nameArea = (area: Position, name: string) => rename(db.areaNames, AREA_KM, area, name)

/** The same for a single place, such as home or work, which can also be given a kind. An empty name takes it away. */
export const nameSpot = (spot: Position, name: string, kind?: PlaceKind) => rename(db.spotNames, SPOT_KM, spot, name, kind)

/** Remembers which city is home. */
export const chooseHome = ({ lat, lon }: { lat: number; lon: number }) =>
  db.transaction('rw', db.meta, async () => {
    await db.meta.put({ key: 'home', value: `${lat},${lon}` })
    await touch()
  })

export async function readHome() {
  const [lat, lon] = (await db.meta.get('home'))?.value.split(',').map(Number) ?? []
  return lat !== undefined && lon !== undefined && Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : undefined
}

/** Changes the note or the mark of a day. A day left with neither is removed. */
async function changeDay(day: string, change: Partial<Omit<DayNote, 'day'>>) {
  await db.transaction('rw', db.dayNotes, db.meta, async () => {
    const next: DayNote = { ...(await db.dayNotes.get(day)), ...change, day }
    if (!next.note) delete next.note
    if (!next.mark) delete next.mark
    if (next.note || next.mark) await db.dayNotes.put(next)
    else await db.dayNotes.delete(day)
    await touch()
  })
}

export const writeNote = (day: string, note: string) => changeDay(day, { note: note.trim() || undefined })
export const markDay = (day: string, mark?: DayMark) => changeDay(day, { mark })

/** Names the trip from one day to another. A name kept with another day of the same trip is replaced. */
export const nameTrip = ({ from, to }: { from: string; to: string }, name: string) =>
  db.transaction('rw', db.tripNames, db.meta, async () => {
    await db.tripNames.where('day').between(from, to, true, true).delete()
    await db.tripNames.put({ day: from, name })
    await touch()
  })

/**
 * The places that someone chose not to name, so nobody asks about them again. That is no entry of theirs and needs no
 * backup, but a position says where they were, so it is deleted with the loaded data.
 */
export async function readSkipped(): Promise<{ lat: number; lon: number }[]> {
  return JSON.parse((await db.meta.get('skippedPlaces'))?.value ?? '[]')
}

export const skipPlace = ({ lat, lon }: { lat: number; lon: number }) =>
  db.transaction('rw', db.meta, async () => {
    await db.meta.put({ key: 'skippedPlaces', value: JSON.stringify([...await readSkipped(), { lat, lon }]) })
  })

/** What is stored next to the data itself. */
export interface Stored {
  /** The loaded files, the one that changed last first. Among hundreds, that is the one someone looks for. */
  files: FileNote[]
  /** Whether files are gone from the folder whose days are still here. */
  filesGone: boolean
  /** When the whole folder was loaded last. What the shortcuts saved since then isn't known here. */
  loadedAt?: string
  /** When names and notes were changed last, and when a backup of them was handed over last. */
  changedAt?: string
  backupAt?: string
  /** Where the places are that need no name. */
  skipped: { lat: number; lon: number }[]
  /** The storage could not be opened. Whatever is in it is still there. */
  failed?: true
}

export async function readStored(): Promise<Stored> {
  const [files, gone, loaded, changed, backup, skipped] = await Promise.all([db.files.orderBy('name').reverse().toArray(), db.meta.get('filesGone'), db.meta.get('loadedAt'), db.meta.get('entriesChangedAt'), db.meta.get('backupSavedAt'), readSkipped()])
  files.sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0))
  return { files, filesGone: gone !== undefined, loadedAt: loaded?.value, changedAt: changed?.value, backupAt: backup?.value, skipped }
}

/** Everything that came from files, oldest first. All keys begin with the time, so tables come in that order by themselves. */
export async function readLoaded(): Promise<Omit<Dataset, 'isSample' | keyof Entries>> {
  const [days, points, screenDays, events, saved] = await Promise.all([db.days.toArray(), db.points.toArray(), db.screenDays.toArray(), db.events.toArray(), db.meta.get('savedAt')])
  // The points of a track are timed in UTC, so near midnight one can belong to the day before or after.
  points.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
  return { days, points, screen: screenDays.flatMap(({ date, apps }) => apps.map(app => ({ date, ...app }))), events, savedAt: saved?.value }
}

/** What the person entered about places and trips. It decides what they are called, and what counts as a trip. */
export async function readNames(): Promise<Omit<Entries, 'dayNotes'>> {
  const [areaNames, spotNames, tripNames, home] = await Promise.all([db.areaNames.toArray(), db.spotNames.toArray(), db.tripNames.toArray(), readHome()])
  return { areaNames, spotNames, tripNames, ...(home ? { home } : {}) }
}

/** What the person wrote about days. */
export const readNotes = (): Promise<DayNote[]> => db.dayNotes.toArray()

export async function readEntries(): Promise<Entries> {
  const [names, dayNotes] = await Promise.all([readNames(), readNotes()])
  return { ...names, dayNotes }
}

/**
 * Two sets of entries as one. Where both have something for the same place, day or trip, the second one counts. What only
 * the first one has stays, such as the kind of a place, or the note for a day that is only marked in the second one.
 */
function join(first: Entries, second: Entries): Entries {
  const names = (radiusKm: number, a: AreaName[], b: AreaName[]) => {
    const isSame = (x: AreaName, y: AreaName) => distanceKm(x.lat, x.lon, y.lat, y.lon) <= radiusKm
    return [...a.filter(x => !b.some(y => isSame(x, y))), ...b.map(y => ({ ...a.find(x => isSame(x, y)), ...y }))]
  }
  const byDay = <T extends { day: DayKey }>(a: T[], b: T[]) => [...Map.groupBy([...a, ...b], x => x.day).values()].map((same): T => Object.assign({}, ...same))
  const home = second.home ?? first.home
  return {
    areaNames: names(AREA_KM, first.areaNames, second.areaNames), spotNames: names(SPOT_KM, first.spotNames, second.spotNames),
    dayNotes: byDay(first.dayNotes, second.dayNotes), tripNames: byDay(first.tripNames, second.tripNames), ...(home ? { home } : {}),
  }
}

/** Puts the entries of a backup in place of the ones on this device. It counts as a backup that is already saved. */
async function restore(backup: Backup) {
  await Promise.all(ENTRY_TABLES().map(t => t.clear()))
  await Promise.all([db.areaNames.bulkPut(backup.areaNames), db.spotNames.bulkPut(backup.spotNames), db.dayNotes.bulkPut(backup.dayNotes), db.tripNames.bulkPut(backup.tripNames)])
  if (backup.home) await db.meta.put({ key: 'home', value: `${backup.home.lat},${backup.home.lon}` })
  else await db.meta.delete('home')
  await db.meta.bulkPut([{ key: 'entriesChangedAt', value: backup.savedAt }, { key: 'backupSavedAt', value: backup.savedAt }])
}

/** Remembers when a backup was handed over, to say later whether anything changed since. */
export const backupSaved = (savedAt: string) => db.meta.put({ key: 'backupSavedAt', value: savedAt })

export async function deleteEverything() {
  // Settings are kept, because they are choices and not loaded data. The home city and skipped places say where someone
  // was, so they go too, and so do names, notes and the times of their last change and backup.
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.filter(t => t.name !== 'meta').map(t => t.clear()))
    await db.meta.bulkDelete(['savedAt', 'loadedAt', 'home', 'entriesChangedAt', 'backupSavedAt', 'skippedPlaces', 'filesGone'])
  })
  // Until 21 December 2026 the app kept its data under this name, in the same browser and at the same address. Nobody waits
  // for this, because a window that still shows that app can hold it.
  void Dexie.delete('my-dashboard').catch(() => {})
}
