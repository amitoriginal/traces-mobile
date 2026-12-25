import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { db, nameSpot, readNames, readStored, writeNote } from '@web/data/db'
import { parseBackup, toBackupText } from '@web/data/entries'
import { forgetEverything, loadFolder, loading, saveCopy, sources, takeIn, turnOff, turnOn } from '../src/collect/collect'
import { phone } from './collector'
import { Directory } from './files'

const SAVE = '2026-12-16T08:00:00+01:00 | 48.20820 | 16.37380'
const made: string[] = []
const folder = (files: Record<string, string> = {}) => {
  const path = mkdtempSync(join(tmpdir(), 'traces-'))
  made.push(path)
  for (const [name, text] of Object.entries(files)) writeFileSync(join(path, name), text)
  return path
}
const own = () => parseBackup(readFileSync(join(phone.folder, 'backup.json'), 'utf8')).backup!
const elsewhere = (savedAt: string) => ({
  'places-2026-11.txt': '2026-11-03T09:00:00+01:00 | 47.07070 | 15.43950\n',
  'backup.json': toBackupText({ areaNames: [], spotNames: [{ id: '47.07070,15.43950', lat: 47.0707, lon: 15.4395, name: 'Library' }], dayNotes: [], tripNames: [], skipped: [] } as never, savedAt),
})

beforeEach(async () => {
  Object.assign(phone, { folder: folder(), access: {}, steps: [], photos: [], photosSince: [], savesPlaces: false, placesSaved: 0 })
  Directory.picked = undefined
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
  expect([phone.savesPlaces, phone.placesSaved]).toEqual([true, 1])
  await turnOff('places')
  await takeIn()
  expect([phone.savesPlaces, phone.placesSaved]).toEqual([false, 1])
  expect(sources.get().places).toMatchObject({ on: false })
})

it('shows as on what was turned on while a round of taking in went on', async () => {
  // Coming back from the phone's question starts one.
  const round = takeIn()
  await Promise.all([round, turnOn('places')])
  expect(sources.get().places).toMatchObject({ on: true, access: 'granted' })
  expect(phone.placesSaved).toBe(1)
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
  expect((await readNames()).spotNames.map(n => n.name)).toEqual(['Library'])
  expect(own().spotNames.map(n => n.name)).toEqual(['Library'])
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
  expect(await saveCopy()).toBe('cancelled')
})

it('copies its own files, with the newest names, into a folder that someone picks', async () => {
  writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
  await takeIn()
  await nameSpot({ id: '48.20820,16.37380', lat: 48.2082, lon: 16.3738 } as never, 'Office')
  Directory.picked = folder({ 'places-2026-12.txt': 'an older copy' })
  expect(await saveCopy()).toBe('saved')
  expect(readdirSync(Directory.picked).sort()).toEqual(['backup.json', 'places-2026-12.txt'])
  expect(readFileSync(join(Directory.picked, 'places-2026-12.txt'), 'utf8')).toBe(`${SAVE}\n`)
  expect(readFileSync(join(Directory.picked, 'backup.json'), 'utf8')).toContain('Office')
})

it('forgets everything, and saves nothing any more', async () => {
  writeFileSync(join(phone.folder, 'places-2026-12.txt'), `${SAVE}\n`)
  await turnOn('places')
  await writeNote('2026-12-16', 'First snow')
  await takeIn()
  await forgetEverything()
  await takeIn()
  expect([await db.points.count(), readdirSync(phone.folder), phone.savesPlaces]).toEqual([0, [], false])
})
