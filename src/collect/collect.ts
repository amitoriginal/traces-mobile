import { Directory, File } from 'expo-file-system'
import { AppState, Platform } from 'react-native'
import { toDayKey } from '@web/data/dates'
import { backupSaved, db, deleteEverything, loadFiles, readEntries, readStored, type LoadProgress, type LoadResult } from '@web/data/db'
import { countEntries, parseBackup, toBackupText } from '@web/data/entries'
import { mergeDays } from '@web/data/merge'
import collector, { type Access, type Source } from '../../modules/traces-collector'
import { makeStore } from '../store'
import { FIRST_STEPS, recordsOf, stepsFrom, yearText } from './steps'

/** What this phone can save by itself. Screen time on an iPhone comes from a shortcut, because no app may read it there. */
export const SOURCES: Source[] = Platform.OS === 'ios' ? ['places', 'steps', 'photos'] : ['places', 'steps', 'photos', 'screen']
const DAY = 86_400_000
const PHOTOS_FILE = 'photos-this-phone.txt'
const BACKUP_FILE = 'backup.json'

const nameOf = (source: Source) => `collects ${source}`
const isOn = async (source: Source) => (await db.meta.get(nameOf(source)))?.value === 'on'
/** In one go of its own, so it isn't lost along with something else that is stored at the same time and fails. */
const remember = (key: string, value: string) => db.transaction('rw', db.meta, () => db.meta.put({ key, value }))

export interface SourceState { on: boolean; access: Access; failed?: boolean }
/** How things stand with each source, for the Data tab. Empty until it has been looked up. */
export const sources = makeStore<Partial<Record<Source, SourceState>>>({})
const set = (source: Source, state: SourceState) => sources.set({ ...sources.get(), [source]: state })

/** Looks up what the phone allows now. Someone can change that in its settings at any time. */
export async function lookUp() {
  await Promise.all(SOURCES.map(async source => {
    const [on, access] = await Promise.all([isOn(source), collector.access(source).catch((): Access => 'unavailable')])
    set(source, { ...sources.get()[source], on, access })
  }))
}

const allows = (access: Access) => access === 'granted' || access === 'partly'

/** Files as the web app's loader wants them. */
const readable = (file: File) => ({ name: file.name, size: file.size, text: () => file.text(), ...(file.modificationTime ? { lastModified: file.modificationTime } : {}) })
const ownFolder = () => new Directory(collector.folder)
const filesIn = (folder: Directory): File[] => folder.list().flatMap(item => (item instanceof Directory ? filesIn(item) : [item]))
/** On an iPhone, someone can put other things next to them in the Files app. */
const ownFiles = () => ownFolder().list().filter((item): item is File => item instanceof File && /\.(txt|json|geojson)$/i.test(item.name))

async function takeSteps() {
  const now = new Date()
  const today = toDayKey(now)
  const hasRead = (await db.meta.get('steps read'))?.value !== undefined
  const from = (hasRead ? stepsFrom(await db.days.toArray(), today) : undefined) ?? FIRST_STEPS
  const days = recordsOf(await collector.readSteps(Date.parse(`${from}T00:00:00`), now.getTime()), today)
  if (!days.length) return
  await db.transaction('rw', db.days, db.meta, async () => {
    const known = await db.days.bulkGet(days.map(d => d.date))
    await db.days.bulkPut(mergeDays(known.filter(d => d !== undefined), days))
    await db.meta.bulkPut([{ key: 'savedAt', value: now.toISOString() }, { key: 'steps read', value: now.toISOString() }])
  })
}

async function takePhotos() {
  const now = new Date()
  const access = sources.get().photos?.access
  const [last = '', allowed] = (await db.meta.get('photos read'))?.value.split(' ') ?? []
  // Whoever picks more photos, or allows all of them, brings old ones into sight. Otherwise only new ones are read.
  const isAll = access === 'granted' && allowed === access
  const lines = await collector.readPhotos(isAll ? Date.parse(last) - DAY : 0)
  // They go through the same reader as a file of a shortcut, because it knows when two photos are the same one.
  if (lines.length) await loadFiles([{ name: PHOTOS_FILE, size: lines.length, text: async () => lines.join('\n') }], { again: true })
  await remember('photos read', `${now.toISOString()} ${access}`)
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

/** One round of taking in. One thing that fails stops nothing else. */
async function round() {
  const attempt = async (what: Source | 'files' | 'names', work: () => Promise<unknown>) => {
    try {
      await work()
      if (what !== 'files' && what !== 'names' && sources.get()[what]?.failed) set(what, { ...sources.get()[what]!, failed: false })
    } catch (error) {
      console.error(`Taking in ${what} failed`, error)
      if (what !== 'files' && what !== 'names' && sources.get()[what]) set(what, { ...sources.get()[what]!, failed: true })
    }
  }
  await lookUp()
  const now = sources.get()
  const can = (source: Source) => now[source]?.on && allows(now[source].access)
  if (can('places')) await attempt('places', () => collector.savePlaceNow())
  if (can('screen')) await attempt('screen', () => collector.saveScreenTime!())
  await attempt('files', () => loadFiles(ownFiles().map(readable)))
  if (can('steps')) await attempt('steps', takeSteps)
  if (can('photos')) await attempt('photos', takePhotos)
  await attempt('names', keepEntries)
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
  await remember(nameOf(source), 'on')
  if (source === 'places') await collector.savePlaces(true)
  await lookUp()
  await takeIn()
}

/** Everything that was saved until now stays. */
export async function turnOff(source: Source) {
  await remember(nameOf(source), 'off')
  if (source === 'places') await collector.savePlaces(false)
  await lookUp()
}

/** Keeps taking in, now and whenever someone comes back to the app. */
export function keepTakingIn() {
  void takeIn()
  const listener = AppState.addEventListener('change', state => { if (state === 'active') void takeIn() })
  const changes = collector.addListener('change', () => { void takeIn() })
  return () => {
    listener.remove()
    changes.remove()
  }
}

export type Loaded = { status: 'idle' | 'reading' | 'failed' } | { status: 'done'; result: LoadResult }
export const loading = makeStore<Loaded>({ status: 'idle' })
export const progress = makeStore<LoadProgress>({ done: 0, total: 0, storing: false })

async function load(pick: () => Promise<File[] | undefined>, again = false) {
  const files = await pick()
  if (!files) return
  progress.set({ done: 0, total: files.length, storing: false })
  loading.set({ status: 'reading' })
  try {
    loading.set({ status: 'done', result: await loadFiles(files.map(readable), { again, onProgress: progress.set }) })
    await keepEntries()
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
export const loadFolder = (again = false) => load(async () => { const folder = await pickFolder(); return folder && filesIn(folder) }, again)
export const loadSingle = () => load(async () => { const picked = await File.pickFileAsync({ multipleFiles: true }); return picked.canceled ? undefined : picked.result })

/**
 * Writes all that this phone has saved by itself into a folder that the person picks, as plain files. Another phone can load them.
 * Steps stay out of it on an iPhone, because Apple allows no health data in iCloud. Health brings them along itself.
 */
export async function saveCopy(): Promise<'saved' | 'cancelled'> {
  await keepEntries()
  const folder = await pickFolder()
  if (!folder) return 'cancelled'
  const there = new Map(folder.list().flatMap(item => (item instanceof File ? [[item.name, item] as const] : [])))
  const put = (name: string, text: string) => (there.get(name) ?? folder.createFile(name, name.endsWith('.json') ? 'application/json' : 'text/plain')).write(text)
  for (const file of ownFiles()) put(file.name, await file.text())
  if (Platform.OS === 'android') {
    const days = await db.days.toArray()
    for (const year of new Set(days.map(d => d.date.slice(0, 4)))) put(`health-${year}.txt`, yearText(year, days, new Date().toISOString()))
  }
  return 'saved'
}

/** Everything goes: what is stored, the files that the phone wrote, and the saving itself. */
export async function forgetEverything() {
  for (const source of SOURCES) await turnOff(source)
  await deleteEverything()
  await db.meta.bulkDelete(['steps read', 'photos read'])
  for (const file of ownFiles()) file.delete()
  await lookUp()
}

