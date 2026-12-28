import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { toDayKey } from '@web/data/dates'
import { db, nameSpot, readNames, readStored, writeNote } from '@web/data/db'
import { parseBackup, toBackupText } from '@web/data/entries'
import { forgetEverything, keepTakingIn, loadFolder, loading, loadSingle, placesSince, saveCopy, sources, takeIn, turnOff, turnOn } from '../src/collect/collect'
import { phone } from './collector'
import { Directory, File } from './files'
import { AppState, Platform } from './phone'

const SAVE = '2026-12-16T08:00:00+01:00 | 48.20820 | 16.37380'
const made: string[] = []
const folder = (files: Record<string, string> = {}) => {
  const path = mkdtempSync(join(tmpdir(), 'traces-'))
  made.push(path)
  for (const [name, text] of Object.entries(files)) writeFileSync(join(path, name), text)
  return path
}
const own = () => parseBackup(readFileSync(join(phone.folder, 'backup.json'), 'utf8')).backup!
const names = async () => (await readNames()).spotNames.map(n => n.name).sort()
const OFFICE = { id: '48.20820,16.37380', lat: 48.2082, lon: 16.3738 } as never
const elsewhere = (savedAt: string) => ({
  'places-2026-11.txt': '2026-11-03T09:00:00+01:00 | 47.07070 | 15.43950\n',
  'backup.json': toBackupText({ areaNames: [], spotNames: [{ id: '47.07070,15.43950', lat: 47.0707, lon: 15.4395, name: 'Library' }], dayNotes: [], tripNames: [], skipped: [] } as never, savedAt),
})

beforeEach(async () => {
  Object.assign(phone, { folder: folder(), access: {}, steps: [], photos: [], photosSince: [], stepsSince: [], on: new Set(), placesSaved: 0, meanwhile: {} })
  Directory.picked = undefined
  File.picked = undefined
  Platform.OS = 'ios'
  await forgetEverything()
  loading.set({ status: 'idle' })
})
afterEach(() => { for (const path of made.splice(0)) rmSync(path, { recursive: true, force: true }) })

it('takes in what the phone wrote down by itself', async () => {
  writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
  await takeIn()
  expect((await db.points.toArray()).map(p => [p.day, p.lat])).toEqual([['2026-12-16', 48.2082]])
})

it('saves nothing before someone turns it on, and nothing after they turn it off', async () => {
  await takeIn()
  expect(phone.placesSaved).toBe(0)
  await turnOn('places')
  expect([[...phone.on], phone.placesSaved]).toEqual([['places'], 1])
  await turnOff('places')
  await takeIn()
  expect([[...phone.on], phone.placesSaved]).toEqual([[], 1])
  expect(sources.get().places).toMatchObject({ on: false })
})

it('remembers since when places are on, also on a new iPhone that only got the switches back', async () => {
  const today = toDayKey(new Date())
  expect(await placesSince()).toBeUndefined()
  await turnOn('places')
  expect(await placesSince()).toBe(today)
  // Allowing more later on is no new beginning.
  await db.meta.put({ key: 'places since', value: '2026-10-01' })
  await turnOn('places')
  expect(await placesSince()).toBe('2026-10-01')
  await turnOff('places')
  await turnOn('places')
  expect(await placesSince()).toBe(today)
  await db.meta.delete('places since')
  await takeIn()
  expect(await placesSince()).toBe(today)
})

it('shows as on what was turned on while a round of taking in went on', async () => {
  // Coming back from the phone's question starts one.
  const round = takeIn()
  await Promise.all([round, turnOn('places')])
  expect(sources.get().places).toMatchObject({ on: true, access: 'granted' })
  expect(phone.placesSaved).toBeGreaterThan(0)
})

it('reads every photo once, then only new ones, and all again when more are allowed', async () => {
  phone.access.photos = 'partly'
  await turnOn('photos')
  await takeIn()
  // Someone can pick more of them at any time, also old ones.
  expect(phone.photosSince).toEqual([0, 0])
  phone.access.photos = 'granted'
  await takeIn()
  await takeIn()
  expect(phone.photosSince.slice(0, 3)).toEqual([0, 0, 0])
  expect(phone.photosSince[3]).toBeGreaterThan(Date.now() - 2 * 86_400_000)
})

it('keeps names and notes in a file next to the others, and renews it only when something changed', async () => {
  await takeIn()
  expect(readdirSync(phone.folder)).toEqual([])
  await writeNote('2026-12-16', 'First snow')
  await takeIn()
  const first = own()
  expect(first.dayNotes.map(n => n.note)).toEqual(['First snow'])
  await takeIn()
  expect(own().savedAt).toBe(first.savedAt)
  await writeNote('2026-12-16', '')
  await takeIn()
  expect(own().dayNotes).toEqual([])
})

it('keeps names that came with another folder in its own file, too', async () => {
  Directory.picked = folder(elsewhere('2026-11-30T10:00:00.000Z'))
  await loadFolder()
  expect(loading.get()).toMatchObject({ status: 'done', result: { filesRead: 2, backup: { used: true } } })
  expect(await names()).toEqual(['Library'])
  expect(own().spotNames.map(n => n.name)).toEqual(['Library'])
})

it('takes names from another folder although this phone has renewed its own file since', async () => {
  await nameSpot(OFFICE, 'Office')
  await takeIn()
  Directory.picked = folder(elsewhere('2026-11-30T10:00:00.000Z'))
  await loadFolder()
  expect(loading.get()).toMatchObject({ result: { backup: { used: true, joined: true } } })
  expect(await names()).toEqual(['Library', 'Office'])
  // Whoever deletes one here doesn't want it back with the next load.
  await nameSpot({ id: '47.07070,15.43950', lat: 47.0707, lon: 15.4395 } as never, '')
  await loadFolder(true)
  expect(loading.get()).toMatchObject({ result: { backup: { used: false } } })
  expect(await names()).toEqual(['Office'])
})

it('takes names from another device although a newer copy of this phone lies next to them', async () => {
  await nameSpot(OFFICE, 'Office')
  Directory.picked = folder(elsewhere('2026-11-30T10:00:00.000Z'))
  await saveCopy()
  await loadFolder()
  expect(loading.get()).toMatchObject({ result: { backup: { used: true, joined: true } } })
  expect(await names()).toEqual(['Library', 'Office'])
})

it('takes only the newest of several backups, also with the next load', async () => {
  const older = { ...elsewhere('2026-11-30T10:00:00.000Z') }
  Directory.picked = folder({ ...older, 'backup 2.json': older['backup.json'].replace('2026-11-30', '2026-12-01').replace('Library', 'Reading room') })
  await loadFolder()
  await loadFolder(true)
  expect(await names()).toEqual(['Reading room'])
})

it('does not take the files of this phone for deleted ones when another folder is loaded', async () => {
  writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
  await takeIn()
  Directory.picked = folder(elsewhere('2026-11-30T10:00:00.000Z'))
  await loadFolder()
  const { files, filesGone } = await readStored()
  expect(files.map(f => f.name).sort()).toEqual(['backup.json', 'places-2026-11.txt', 'places-2026-12.txt'])
  expect(filesGone).toBe(false)
})

it('does nothing when someone closes the picker', async () => {
  await loadFolder()
  expect(loading.get()).toEqual({ status: 'idle' })
  expect(await saveCopy()).toBeUndefined()
})

it('copies its own files, with the newest names, into a folder that someone picks', async () => {
  writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
  await takeIn()
  await nameSpot(OFFICE, 'Office')
  Directory.picked = folder()
  const copy = join(Directory.picked, (await saveCopy())!)
  expect(readdirSync(copy).sort()).toEqual(['backup.json', 'places-2026-12.txt'])
  expect(readFileSync(join(copy, 'places-2026-12.txt'), 'utf8')).toBe(`${SAVE}\n`)
  expect(readFileSync(join(copy, 'backup.json'), 'utf8')).toContain('Office')
})

it('never writes over what another phone or a shortcut has saved', async () => {
  const other = { 'places-2026-12.txt': '2026-12-02T09:00:00+01:00 | 47.07070 | 15.43950\n' }
  Directory.picked = folder(other)
  await loadFolder()
  writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
  await takeIn()
  const copies = [await saveCopy(), await saveCopy()]
  expect(new Set(copies).size).toBe(2)
  expect(readFileSync(join(Directory.picked, 'places-2026-12.txt'), 'utf8')).toBe(other['places-2026-12.txt'])
  // A new phone reads all of it from the one folder.
  await forgetEverything()
  await loadFolder()
  expect((await db.points.toArray()).map(p => p.day)).toEqual(['2026-12-02', '2026-12-16'])
})

it('brings no name back with its own copy that was deleted since', async () => {
  await nameSpot(OFFICE, 'Office')
  Directory.picked = folder()
  await saveCopy()
  await nameSpot(OFFICE, '')
  await loadFolder()
  expect(await names()).toEqual([])
})

it('leaves no half copy behind', async () => {
  writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
  Directory.picked = folder()
  const { createFile } = Directory.prototype
  Directory.prototype.createFile = () => { throw new Error('The disk is full') }
  await expect(saveCopy()).rejects.toThrow('full')
  Directory.prototype.createFile = createFile
  expect(readdirSync(Directory.picked)).toEqual([])
})

it('puts steps into a copy on Android, and today as a day that isn’t over', async () => {
  Platform.OS = 'android'
  await db.days.bulkPut([{ date: '2025-12-31', steps: 4102 }, { date: '2026-01-01', steps: 8012 }])
  Directory.picked = folder()
  const copy = join(Directory.picked, (await saveCopy())!)
  expect(readdirSync(copy).sort()).toEqual(['health-2025.txt', 'health-2026.txt'])
  expect(readFileSync(join(copy, 'health-2026.txt'), 'utf8')).toMatch(/^saved \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d\nsteps\n2026-01-01\n8012\n$/)
})

it('says which files are still in iCloud, and leaves none out without a word', async () => {
  Directory.picked = folder({ '.places-2026-10.txt.icloud': 'bplist', 'places-2026-11.txt': '2026-11-03T09:00:00+01:00 | 47.07070 | 15.43950\n' })
  await loadFolder()
  expect(loading.get()).toMatchObject({ result: { ours: 2, filesRead: 1, problems: [{ name: 'places-2026-10.txt', text: expect.stringContaining('iCloud') }] } })
})

it('writes a note into its file when someone leaves the app', async () => {
  const stop = keepTakingIn()
  await takeIn()
  await writeNote('2026-12-16', 'First snow')
  AppState.change('background')
  await expect.poll(() => own().dayNotes.map(n => n.note)).toEqual(['First snow'])
  stop()
})

it('shows what is there already while the phone still looks for its position', async () => {
  writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
  let found = () => {}
  phone.access.places = 'granted'
  phone.on.add('places')
  phone.meanwhile.place = () => new Promise(resolve => { found = resolve })
  const round = takeIn()
  await expect.poll(() => db.points.count()).toBe(1)
  writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n2026-12-16T09:00:00+01:00 | 48.25000 | 16.40000\n`)
  found()
  await round
  expect(await db.points.count()).toBe(2)
})

it('stores no steps that were turned off while they were read', async () => {
  phone.steps = [{ date: '2026-12-15', steps: 6540 }]
  phone.meanwhile.steps = () => turnOff('steps')
  await turnOn('steps')
  expect(await db.days.count()).toBe(0)
})

it('forgets everything, and saves nothing any more', async () => {
  writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
  await turnOn('places')
  await writeNote('2026-12-16', 'First snow')
  await takeIn()
  await forgetEverything()
  await takeIn()
  expect([await db.points.count(), readdirSync(phone.folder), [...phone.on]]).toEqual([0, [], []])
})

it('brings nothing back that is deleted while the app takes in', async () => {
  for (const source of ['places', 'steps', 'photos'] as const) {
    phone.on.add(source)
    phone.access[source] = 'granted'
  }
  phone.steps = [{ date: '2026-12-15', steps: 6540 }]
  phone.photos = ['2026-12-14T12:00:00+01:00 | 48.21000 | 16.36000']
  for (const slow of ['place', 'steps'] as const) {
    writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
    let go = () => {}
    phone.meanwhile = { [slow]: () => new Promise<void>(resolve => { go = resolve }) }
    const round = takeIn()
    await expect.poll(() => db.points.count()).toBeGreaterThan(0)
    const gone = forgetEverything()
    await expect.poll(() => phone.on.size).toBe(0)
    go()
    await Promise.all([round, gone])
    expect([await db.points.count(), await db.days.count(), readdirSync(phone.folder)], `while it waited for ${slow}`).toEqual([0, 0, []])
    for (const source of ['places', 'steps', 'photos'] as const) phone.on.add(source)
  }
})

/** Only the long wait is cut short. Everything else keeps its own time. */
function impatient() {
  const waits: (() => void)[] = []
  const real = globalThis.setTimeout
  const clock = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((act: () => void, after?: number) => {
    if ((after ?? 0) < 60_000) return real(act, after)
    waits.push(act)
    return 0
  }) as never)
  return { waits, giveUp: () => waits.splice(0).forEach(act => act()), clock }
}

it('goes on without Health when it never answers, and says so after a while', async () => {
  const { giveUp, clock } = impatient()
  try {
    phone.meanwhile.steps = () => new Promise(() => {})
    phone.access.steps = 'granted'
    phone.on.add('steps')
    writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
    const round = takeIn()
    await expect.poll(() => db.points.count()).toBe(1)
    await forgetEverything()
    expect([await db.points.count(), readdirSync(phone.folder)]).toEqual([0, []])
    giveUp()
    await round
    expect(sources.get().steps).toMatchObject({ failed: true })
  } finally {
    clock.mockRestore()
  }
})

it('stores photos that take longer than anyone waits, and reads them only once', async () => {
  const { waits, giveUp, clock } = impatient()
  try {
    let answer = () => {}
    phone.photos = ['2026-12-14T12:00:00+01:00 | 48.21000 | 16.36000']
    phone.meanwhile.photos = () => new Promise(resolve => { answer = resolve })
    phone.access.photos = 'granted'
    phone.on.add('photos')
    for (let opened = 0; opened < 3; opened++) {
      const round = takeIn()
      await expect.poll(() => waits.length).toBe(1)
      giveUp()
      await round
      expect(sources.get().photos).toMatchObject({ failed: true })
    }
    expect(phone.photosSince).toEqual([0])
    answer()
    await expect.poll(() => sources.get().photos?.failed).toBe(false)
    expect(await db.points.count()).toBe(1)
    phone.meanwhile = {}
    await takeIn()
    expect(phone.photosSince).toHaveLength(2)
    expect(phone.photosSince[1]).toBeGreaterThan(0)
  } finally {
    clock.mockRestore()
  }
})

it('takes no answer from before everything was deleted for one of the time after it', async () => {
  let answer = () => {}
  phone.access = { steps: 'granted', photos: 'granted' }
  phone.on.add('steps').add('photos')
  phone.steps = [{ date: '2026-12-15', steps: 6540 }]
  phone.meanwhile.steps = () => new Promise(resolve => { answer = resolve })
  let answerPhotos = () => {}
  phone.meanwhile.photos = () => new Promise(resolve => { answerPhotos = resolve })
  const round = takeIn()
  await expect.poll(() => [phone.stepsSince.length, phone.photosSince.length]).toEqual([1, 1])
  const [oldSteps, oldPhotos] = [answer, answerPhotos]
  await forgetEverything()
  phone.meanwhile = {}
  const again = Promise.all([turnOn('steps'), turnOn('photos')])
  await expect.poll(() => phone.on.size).toBe(2)
  oldSteps()
  oldPhotos()
  await Promise.all([round, again])
  // Both are asked for from the very beginning again, and not only from the end of the old answer.
  expect(phone.photosSince.slice(0, 2)).toEqual([0, 0])
  expect(phone.stepsSince[1]).toBe(phone.stepsSince[0])
})

it('takes the names of a file that someone picks by itself, although a newer one lay next to it before', async () => {
  const library = elsewhere('2026-12-20T10:00:00.000Z')
  const office = toBackupText({ areaNames: [], spotNames: [{ id: '48.20820,16.37380', lat: 48.2082, lon: 16.3738, name: 'Office' }], dayNotes: [], tripNames: [], skipped: [] } as never, '2026-12-22T10:00:00.000Z')
  Directory.picked = folder({ ...library, 'backup 2.json': office })
  await loadFolder()
  expect(await names()).toEqual(['Office'])
  File.picked = [join(Directory.picked, 'backup.json')]
  await loadSingle()
  expect(await names()).toEqual(['Library', 'Office'])
})

it('reads the places next to a new backup, also after one that opened only at the second try', async () => {
  Directory.picked = folder(elsewhere('2026-11-30T10:00:00.000Z'))
  const { text } = File.prototype
  let tries = 0
  File.prototype.text = function (this: File) { return this.name === 'backup.json' && !tries++ ? Promise.reject(new Error('It is still in iCloud')) : text.call(this) }
  try {
    await loadFolder()
  } finally {
    File.prototype.text = text
  }
  expect(await names()).toEqual(['Library'])
  Directory.picked = folder({ ...elsewhere('2026-12-02T10:00:00.000Z'), 'places-2026-10.txt': '2026-10-03T09:00:00+02:00 | 47.07070 | 15.43950\n' })
  await loadFolder()
  expect((await db.points.toArray()).map(p => p.day).sort()).toEqual(['2026-10-03', '2026-11-03'])
})

it('leaves alone what someone put next to its files', async () => {
  writeFileSync(join(phone.folder, 'packing list.txt'), 'socks')
  await takeIn()
  await forgetEverything()
  expect(readdirSync(phone.folder)).toEqual(['packing list.txt'])
})
