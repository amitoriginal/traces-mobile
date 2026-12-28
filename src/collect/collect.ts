import { Directory, File } from 'expo-file-system'
import { AppState, Platform } from 'react-native'
import { toDayKey } from '@web/data/dates'
import { backupSaved, db, deleteEverything, loadFiles, readEntries, readStored, type LoadProgress, type LoadResult } from '@web/data/db'
import { countEntries, parseBackup, toBackupText } from '@web/data/entries'
import { mergeDays } from '@web/data/merge'
import { fileKind } from '@web/data/parse'
import collector, { type Access, type Source } from '../../modules/traces-collector'
import { makeStore } from '../store'
import { byClock, FIRST_STEPS, recordsOf, stepsFrom, yearText } from './steps'

/** What this phone can save by itself. Screen time on an iPhone comes from a shortcut, because no app may read it there. */
export const SOURCES: Source[] = Platform.OS === 'ios' ? ['places', 'steps', 'photos'] : ['places', 'steps', 'photos', 'screen']
const DAY = 86_400_000
const PHOTOS_FILE = 'photos-this-phone.txt'
const BACKUP_FILE = 'backup.json'
/** What this file remembers next to the web app's own notes. It goes with everything else. */
const NOTES = { steps: 'steps read', photos: 'photos read', backups: 'backups met', since: 'places since' }

/** In one go of its own, so it isn't lost along with something else that is stored at the same time and fails. */
const remember = (key: string, value: string) => db.transaction('rw', db.meta, () => db.meta.put({ key, value }))

export interface SourceState { on: boolean; access: Access; failed?: boolean }
/** How things stand with each source, for the Data tab. Empty until it has been looked up. */
export const sources = makeStore<Partial<Record<Source, SourceState>>>({})
const set = (source: Source, state: SourceState) => sources.set({ ...sources.get(), [source]: state })

/** Looks up what the phone allows now. Someone can change that in its settings at any time. */
export async function lookUp() {
  await Promise.all(SOURCES.map(async source => {
    const access = await collector.access(source).catch((): Access => 'unavailable')
    set(source, { ...sources.get()[source], on: collector.isOn(source), access })
  }))
}

/** The day on which places were turned on, to know later which days are missing. */
export const placesSince = async () => (await db.meta.get(NOTES.since))?.value

/** Health or thousands of photos can take long, in milliseconds. After this, the Data tab says that it didn't work, and nothing waits any more. */
const PATIENCE = 5 * 60_000
/** A phone that never answers would keep every later round from beginning. Only the waiting ends, and not the work. */
function inTime<T>(answer: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise<never>((_, fail) => { timer = setTimeout(() => fail(new Error('The phone gave no answer')), PATIENCE) })
  return Promise.race([answer, late]).finally(() => clearTimeout(timer))
}

/** How often each switch was turned. An answer of the phone belongs to the time in which it was asked, and not to what came after. */
const turns: Partial<Record<Source, number>> = {}
const turned = (source: Source) => { turns[source] = (turns[source] ?? 0) + 1 }

type Slow = 'steps' | 'photos'
const reading: Partial<Record<Slow, { turn: number | undefined; work: Promise<void> }>> = {}
/**
 * Reads what can take minutes. When that is longer than anyone waits, it still goes on, and is stored whenever it is there. Until then
 * nothing asks for the same again, or a phone with very many photos would begin anew each time and never come to an end.
 */
function read(source: Slow, take: (isWanted: () => boolean) => Promise<void>): Promise<void> {
  const turn = turns[source]
  const before = reading[source]
  if (before && before.turn === turn) return inTime(before.work)
  const isWanted = () => collector.isOn(source) && turns[source] === turn
  const work = take(isWanted).then(() => tell(source, false)).finally(() => { if (reading[source]?.work === work) delete reading[source] })
  reading[source] = { turn, work }
  return inTime(work)
}

const allows = (access: Access) => access === 'granted' || access === 'partly'

let line: Promise<unknown> = Promise.resolve()
/**
 * Taking in, loading, copying and deleting wait for each other. At the same time, one would bring back what another has just deleted. What
 * the phone or a person has to answer is asked before, or nobody could delete anything until they do.
 */
function inLine<T>(work: () => Promise<T>): Promise<T> {
  const done = line.then(work)
  line = done.catch(() => {})
  return done
}

/** What iCloud keeps elsewhere lies in its folder under such a name, on older versions of iOS. */
const IN_ICLOUD = /^\.(.+)\.icloud$/
/** Files as the web app's loader wants them. One that is still in iCloud can't be opened, and the loader then says so. */
const readable = (file: File) => {
  const elsewhere = file.name.match(IN_ICLOUD)?.[1]
  const text = () => (elsewhere ? Promise.reject(new Error('It is still in iCloud')) : file.text())
  return { name: elsewhere ?? file.name, size: file.size, text, ...(file.modificationTime ? { lastModified: file.modificationTime } : {}) }
}
const ownFolder = () => new Directory(collector.folder)
const filesIn = (folder: Directory): File[] => folder.list().flatMap(item => (item instanceof Directory ? filesIn(item) : [item]))
/** On an iPhone, someone can put other things next to them in the Files app. What Traces doesn't read isn't its own. */
const ownFiles = () => ownFolder().list().filter((item): item is File => item instanceof File && fileKind(item.name) !== 'unknown')
const takeFiles = () => loadFiles(ownFiles().map(readable))

/** Reads what is new, and then stores it in line. */
async function takeSteps(isWanted: () => boolean) {
  const now = new Date()
  const today = toDayKey(now)
  const hasRead = (await db.meta.get(NOTES.steps))?.value !== undefined
  const from = (hasRead ? stepsFrom(await db.days.toArray(), today) : undefined) ?? FIRST_STEPS
  const days = recordsOf(await collector.readSteps(Date.parse(`${from}T00:00:00`), now.getTime()), today)
  await inLine(async () => {
    // Years of steps take a while, and someone can turn them off meanwhile, or delete everything and turn them on again.
    if (!days.length || !isWanted()) return
    await db.transaction('rw', db.days, db.meta, async () => {
      const known = await db.days.bulkGet(days.map(d => d.date))
      await db.days.bulkPut(mergeDays(known.filter(d => d !== undefined), days))
      await db.meta.bulkPut([{ key: 'savedAt', value: now.toISOString() }, { key: NOTES.steps, value: now.toISOString() }])
    })
  })
}

async function takePhotos(isWanted: () => boolean) {
  const now = new Date()
  const access = sources.get().photos?.access
  const [last = '', allowed] = (await db.meta.get(NOTES.photos))?.value.split(' ') ?? []
  // Whoever picks more photos, or allows all of them, brings old ones into sight. Otherwise only new ones are read.
  const isAll = access === 'granted' && allowed === access
  const lines = await collector.readPhotos(isAll ? Date.parse(last) - DAY : 0)
  await inLine(async () => {
    if (!isWanted()) return
    // They go through the same reader as a file of a shortcut, because it knows when two photos are the same one.
    if (lines.length) await loadFiles([{ name: PHOTOS_FILE, size: lines.length, text: async () => lines.join('\n') }], { again: true })
    await remember(NOTES.photos, `${now.toISOString()} ${access}`)
  })
}

/**
 * Names and notes exist only in this app, so they also go into a file next to what the phone saves. It comes back with the phone's
 * own backup, and by hand with Save a copy. What counts is the file itself: names that came with another folder aren't in it yet.
 */
async function keepEntries() {
  const { changedAt } = await readStored()
  if (!changedAt) return
  const file = new File(ownFolder(), BACKUP_FILE)
  const kept = file.exists ? parseBackup(await file.text()).backup?.savedAt : undefined
  if (kept && Date.parse(kept) >= Date.parse(changedAt)) return
  const entries = await readEntries()
  if (!countEntries(entries) && !kept) return
  const savedAt = new Date(Math.max(Date.now(), Date.parse(changedAt))).toISOString()
  file.write(toBackupText(entries, savedAt))
  await backupSaved(savedAt)
}

/** Whether it worked, for the Data tab. */
function tell(what: Source | 'files' | 'names', failed: boolean) {
  if (what === 'files' || what === 'names') return
  const state = sources.get()[what]
  if (state && (state.failed ?? false) !== failed) set(what, { ...state, failed })
}

/** One thing that fails stops nothing else. The Data tab says it of a source. */
async function attempt(what: Source | 'files' | 'names', work: () => Promise<unknown>) {
  try {
    await work()
    tell(what, false)
  } catch (error) {
    console.error(`Taking in ${what} failed`, error)
    tell(what, true)
  }
}

async function round() {
  await lookUp()
  // On a new iPhone the switches come back with its backup, and the storage doesn't.
  if (collector.isOn('places') && !await placesSince()) await remember(NOTES.since, toDayKey(new Date()))
  const now = sources.get()
  const can = (source: Source) => now[source]?.on && allows(now[source].access)
  // A phone can look for its position for many seconds. What is there already is on the screen by then.
  const writing = [
    ...(can('places') ? [attempt('places', () => collector.savePlaceNow())] : []),
    ...(can('screen') ? [attempt('screen', () => collector.saveScreenTime!())] : []),
  ]
  await inLine(async () => {
    await attempt('files', takeFiles)
    await attempt('names', keepEntries)
  })
  await Promise.all([
    ...(can('steps') ? [attempt('steps', () => read('steps', takeSteps))] : []),
    ...(can('photos') ? [attempt('photos', () => read('photos', takePhotos))] : []),
    ...(writing.length ? [Promise.all(writing).then(() => inLine(() => attempt('files', takeFiles)))] : []),
  ])
}

let running: Promise<void> | undefined
let next: Promise<void> | undefined
/**
 * Takes in what the phone has saved since the last time, and what it can be asked for. While one round goes on, a call waits for one
 * more after it, because what was just turned on may have come too late for the first one.
 */
export function takeIn(): Promise<void> {
  if (running) {
    next ??= running.then(() => {
      next = undefined
      return takeIn()
    })
    return next
  }
  running = round().finally(() => { running = undefined })
  return running
}

/** Asks for permission and begins to save. Where the phone says no, the Data tab tells how to change that. */
export async function turnOn(source: Source) {
  await collector.ask(source)
  // Whoever only allows more now has them on already.
  if (!collector.isOn(source)) {
    turned(source)
    if (source === 'places') await remember(NOTES.since, toDayKey(new Date()))
  }
  await collector.turn(source, true)
  await lookUp()
  await takeIn()
}

/** Everything that was saved until now stays. */
export async function turnOff(source: Source) {
  turned(source)
  await collector.turn(source, false)
  await lookUp()
}

/** Keeps taking in, now and whenever someone comes back to the app. */
export function keepTakingIn() {
  void takeIn()
  const listener = AppState.addEventListener('change', state => {
    if (state === 'active') void takeIn()
    // Someone who has just written a note can lose the phone before the app is opened again.
    if (state === 'background') void inLine(() => attempt('names', keepEntries))
  })
  const changes = collector.addListener('change', () => { void takeIn() })
  return () => {
    listener.remove()
    changes.remove()
  }
}

export type Loaded = { status: 'idle' | 'reading' | 'failed' } | { status: 'done'; result: LoadResult }
export const loading = makeStore<Loaded>({ status: 'idle' })
export const progress = makeStore<LoadProgress>({ done: 0, total: 0, storing: false })

const metBackups = async () => (await db.meta.get(NOTES.backups))?.value.split(' ') ?? []
const meetBackups = async (savedAt: string[]) => remember(NOTES.backups, [...new Set([...await metBackups(), ...savedAt])].join(' '))

/**
 * The rules use a backup only when it is newer than the last one. This phone renews its own with every change, so the names and notes of
 * another device would nearly always be too old for it. When they come for the first time, the last one is forgotten, and the rules put
 * both together. Later on they are older ones again, or a name that was deleted here would come back every time.
 *
 * Gives the files to load, and which backups are new here. Those that are known stay out, because the rules take only the newest of all, and
 * that can be a copy of this very phone, in a folder of its own next to the others. Whoever picks a known one by itself wants just that one.
 */
async function makeRoomForNames<F extends { name: string; text: () => Promise<string> }>(files: F[], byItself: boolean) {
  const met = await metBackups()
  const savedAt = new Map<F, string>()
  for (const file of files.filter(file => fileKind(file.name) === 'backup')) {
    const found = parseBackup(await file.text().catch(() => '')).backup?.savedAt
    if (found) savedAt.set(file, found)
  }
  const unmet = [...savedAt.values()].filter(moment => !met.includes(moment))
  const wanted = unmet.length || !byItself ? unmet : [...savedAt.values()]
  if (!wanted.length) return { files, unmet }
  await db.transaction('rw', db.meta, () => db.meta.delete('backupSavedAt'))
  return { files: files.filter(file => !savedAt.has(file) || wanted.includes(savedAt.get(file)!)), unmet }
}

async function load(pick: () => Promise<File[] | undefined>, { again = false, byItself = false }) {
  const files = (await pick())?.map(readable)
  if (!files) return
  progress.set({ done: 0, total: files.length, storing: false })
  loading.set({ status: 'reading' })
  try {
    const result = await inLine(async () => {
      const { files: toLoad, unmet } = await makeRoomForNames(files, byItself)
      const result = await loadFiles(toLoad, { again, onProgress: progress.set })
      // Older ones next to it are known now, too. They would only bring back what was deleted since. The one that was used can be missing among
      // them, when it came from iCloud only a moment later.
      if (result.backup?.used) await meetBackups([...unmet, result.backup.savedAt])
      await attempt('names', keepEntries)
      return result
    })
    loading.set({ status: 'done', result })
  } catch (error) {
    console.error('Loading failed', error)
    loading.set({ status: 'failed' })
  }
}

/** The phone throws when someone closes its picker without choosing, and that is no mistake. */
const pickFolder = () => Directory.pickDirectoryAsync().catch(() => undefined)

/**
 * Files that shortcuts or another phone have saved. `again` reads those too that haven't changed. The web app takes a file that isn't in
 * the folder for a deleted one, and here that would be all files of this phone, so nobody says that this folder is everything.
 */
export const loadFolder = (again = false) => load(async () => { const folder = await pickFolder(); return folder && filesIn(folder) }, { again })
/** Whoever picks single files wants what is in them, also when it was read before. */
export const loadSingle = () => load(async () => { const picked = await File.pickFileAsync({ multipleFiles: true }); return picked.canceled ? undefined : picked.result }, { again: true, byItself: true })

/**
 * Writes all that this phone has saved by itself into a folder that the person picks, as plain files. Another phone can load them.
 * Steps stay out of it on an iPhone, because Apple allows no health data in iCloud. Health brings them along itself.
 *
 * Each copy gets a folder of its own, and its name is the answer. The files of every phone have the same names, one for each month, so in the
 * same folder a copy would replace what another phone has saved.
 */
export async function saveCopy(): Promise<string | undefined> {
  const picked = await pickFolder()
  if (!picked) return undefined
  return inLine(async () => {
    await keepEntries()
    const taken = new Set(picked.list().map(item => item.name))
    const name = `Traces ${toDayKey(new Date())}`
    let free = name
    for (let n = 2; taken.has(free); n++) free = `${name} (${n})`
    const folder = picked.createDirectory(free)
    const put = (name: string, text: string) => folder.createFile(name, name.endsWith('.json') ? 'application/json' : 'text/plain').write(text)
    try {
      for (const file of ownFiles()) {
        const text = await file.text()
        put(file.name, text)
        // It is known here, so loading it later doesn't bring back a name that was deleted since.
        const kept = file.name === BACKUP_FILE && parseBackup(text).backup?.savedAt
        if (kept) await meetBackups([kept])
      }
      if (Platform.OS === 'android') {
        const days = await db.days.toArray()
        for (const year of new Set(days.map(d => d.date.slice(0, 4)))) put(`health-${year}.txt`, yearText(year, days, byClock(new Date())))
      }
    } catch (error) {
      // Half a copy would look like a whole one.
      try { folder.delete() } catch { /* Then the disk or the folder is gone, and that is what the page says. */ }
      throw error
    }
    return free
  })
}

/** Everything goes: the files that the phone wrote, what is stored, and the saving itself. */
export async function forgetEverything() {
  // The switches come first, so whatever goes on at this moment writes nothing any more.
  for (const source of SOURCES) {
    turned(source)
    await collector.turn(source, false)
  }
  await inLine(async () => {
    // Then the files, because the storage would be filled from them again.
    for (const file of ownFiles()) file.delete()
    await db.transaction('rw', db.meta, () => db.meta.bulkDelete(Object.values(NOTES)))
    await deleteEverything()
  })
  await lookUp()
}
