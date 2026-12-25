import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backupSaved, db, deleteEverything, loadFiles, nameSpot, readEntries, readLoaded, readStored, writeNote } from '../src/data/db'
import { toBackupText } from '../src/data/entries'
import { parseFile } from '../src/data/parse'
import { readSetting, setSetting } from '../src/data/settings'

// What the review of the whole project found on the way from files to stored data, on 24 December 2026.

const file = (name: string, text: string, lastModified = 1000) => new File([text], name, { lastModified })
const places = file('places-2026-12.txt', '2026-12-16T08:00:00+01:00 | 48.2082 | 16.3738 | Vienna')
const backup = (savedAt: string, ...days: { day: string; note: string }[]) => file('backup.json', toBackupText({ areaNames: [], spotNames: [{ id: 'flat', lat: 48.2082, lon: 16.3738, name: 'Flat' }], tripNames: [], dayNotes: days }, savedAt), Date.parse(savedAt))
const notes = async () => (await readEntries()).dayNotes.map(d => `${d.day} ${d.note}`)
const whole = { whole: true }

beforeEach(deleteEverything)
afterEach(() => { vi.useRealTimers() })

describe('a backup that comes after something was written here', () => {
  const old = backup('2026-12-10T20:00:00.000Z', { day: '2026-12-01', note: 'Ice skating' }, { day: '2026-12-16', note: 'Old' })

  it('brings back what this app never had, and what was written here stays', async () => {
    // A new phone, on which the backup hadn't arrived yet at the first load.
    await loadFiles([places], whole)
    await writeNote('2026-12-16', 'First day with the new phone')
    expect((await loadFiles([places, old], whole)).backup).toMatchObject({ used: true, joined: true })
    expect(await notes()).toEqual(['2026-12-01 Ice skating', '2026-12-16 First day with the new phone'])
    expect((await readEntries()).spotNames.map(n => n.name)).toEqual(['Flat'])
    // No backup holds both yet, so the app has to ask for one.
    const { changedAt, backupAt } = await readStored()
    expect(Date.parse(changedAt!)).toBeGreaterThan(Date.parse(backupAt!))
    // And the next load of the same folder leaves everything alone.
    expect((await loadFiles([places, old], whole)).backup).toBeUndefined()
    expect(await notes()).toHaveLength(2)
  })

  it('takes the later one where both have something for the same day or place', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-05T09:00:00Z') })
    await writeNote('2026-12-01', 'Written before that backup')
    await nameSpot({ id: 'x', lat: 48.2083, lon: 16.3739 }, 'Old name')
    vi.setSystemTime(new Date('2026-12-24T09:00:00Z'))
    await loadFiles([places, old], whole)
    expect(await notes()).toEqual(['2026-12-01 Ice skating', '2026-12-16 Old'])
    expect((await readEntries()).spotNames.map(n => n.name)).toEqual(['Flat'])
  })

  it('comes back too when what was written was taken away again', async () => {
    await loadFiles([places], whole)
    await writeNote('2026-12-16', 'abc')
    await writeNote('2026-12-16', '')
    expect((await loadFiles([places, old], whole)).backup).toMatchObject({ used: true, joined: false })
    expect(await notes()).toHaveLength(2)
  })

  it('from another storage takes nothing away that no backup holds', async () => {
    await loadFiles([places, old], whole)
    await writeNote('2026-12-12', 'Only here')
    const later = new Date(Date.now() + 60_000).toISOString()
    await loadFiles([places, backup(later, { day: '2026-12-01', note: 'Ice skating' }, { day: '2026-12-14', note: 'Only there' })], whole)
    expect((await notes()).filter(n => n.includes('Only'))).toEqual(['2026-12-12 Only here', '2026-12-14 Only there'])
  })

  it('from a time when the clock was ahead undoes nothing newer', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-06-01T09:00:00Z') })
    await writeNote('2026-12-09', 'Old')
    const ahead = backup('2027-06-01T09:00:00.000Z', { day: '2026-12-09', note: 'Old' })
    await backupSaved('2027-06-01T09:00:00.000Z')
    vi.setSystemTime(new Date('2026-12-20T09:00:00Z'))
    await writeNote('2026-12-09', 'New')
    const { changedAt, backupAt } = await readStored()
    expect(Date.parse(changedAt!)).toBeGreaterThan(Date.parse(backupAt!))
    await loadFiles([places, ahead], whole)
    expect(await notes()).toEqual(['2026-12-09 New'])
  })
})

describe('loading', () => {
  it('forgets nothing because of a folder that has no file of Traces', async () => {
    await loadFiles([places], whole)
    const { loadedAt } = await readStored()
    expect(await loadFiles([file('invoice.pdf', 'x'), file('recipe.txt', 'x')], whole)).toMatchObject({ ours: 0 })
    expect(await readStored()).toMatchObject({ filesGone: false, loadedAt, files: [{ name: 'places-2026-12.txt' }] })
    expect(await loadFiles([places], whole)).toMatchObject({ ours: 1, skipped: 1 })
  })

  it('asks again for a file that could not be read at once, and gives up on one that never can', async () => {
    let tries = 0
    const shy = { name: 'places-2026-12.txt', size: 60, lastModified: 1000, text: () => (++tries < 4 ? Promise.reject(new DOMException('', 'NotFoundError')) : places.text()) }
    expect(await loadFiles([shy])).toMatchObject({ filesRead: 1, placesAdded: 1, problems: [] })
    const gone = { name: 'places-2026-11.txt', size: 60, lastModified: 1000, text: () => Promise.reject(new DOMException('', 'NotFoundError')) }
    expect(await loadFiles([gone, places])).toMatchObject({ ours: 2, problems: [{ name: 'places-2026-11.txt', text: expect.stringContaining('could not be opened') }] })
  })

  it('takes the newer of two files for the same day, in any order', async () => {
    const [older, newer] = [file('screentime-2026-12-15.txt', 'Mail (10m)', 1000), file('screentime-2026-12-15 2.txt', 'Mail (20m)', 2000)]
    for (const order of [[older, newer], [newer, older]]) {
      await deleteEverything()
      await loadFiles(order)
      expect((await readLoaded()).screen.map(r => r.seconds)).toEqual([1200])
    }
  })

  it('reads every one of many files, and tells how far it is', async () => {
    const many = Array.from({ length: 100 }, (_, i) => file(`places-${2000 + i}-01.txt`, `${2000 + i}-01-01T08:00:00Z | 48.2082 | 16.3738 | Vienna`, 1000 + i))
    const seen: number[] = []
    expect(await loadFiles(many, { whole: true, onProgress: p => seen.push(p.done) })).toMatchObject({ filesRead: 100, placesAdded: 100 })
    expect(seen.at(-1)).toBe(100)
    expect(seen).toEqual([...seen].sort((a, b) => a - b))
  })

  it('says an old problem once, and keeps it in the list', async () => {
    const empty = file('health-2026-12-14.txt', 'saved 2026-12-14T21:00:00+01:00\nsteps')
    expect((await loadFiles([empty, places], whole)).problems).toHaveLength(1)
    expect((await loadFiles([empty, places], whole)).problems).toEqual([])
    expect((await readStored()).files.filter(f => f.problems.length)).toHaveLength(1)
    expect((await loadFiles([file('health-2026-12-14.txt', 'saved 2026-12-14T21:00:00+01:00\nsteps\n', 2000)], whole)).problems).toHaveLength(1)
  })
})

describe('odd files', () => {
  it('take an app whose name every object has', async () => {
    for (const name of ['constructor', 'toString', '__proto__']) expect(parseFile('screentime-2026-12-15.txt', `${name} (10m)`).screen[0]?.app).toBe(name)
    expect(await loadFiles([file('screentime-2026-12-15.txt', 'constructor (10m)'), places])).toMatchObject({ screenDays: 1, placesAdded: 1 })
  })

  it('never take long for a single line', () => {
    const spaces = ' '.repeat(100_000)
    const began = performance.now()
    parseFile('places-2026-12.txt', `2026-12-16T08:00:00 | 48.1 | 16.4 | Vienna | song${spaces}a\u2028b`)
    parseFile('health-2026-12-16.txt', `steps\n1${spaces}!`)
    parseFile('screentime-2026-12-15.txt', `Safari (${'1'.repeat(100_000)})`)
    expect(performance.now() - began).toBeLessThan(3000)
  })

  it('may write times with or without spaces', () => {
    expect(parseFile('screentime-2026-12-15.txt', 'Safari (1h35m)\nMail (1 h 5 min)').screen.map(s => s.seconds)).toEqual([5700, 3900])
  })
})

it('gives no streets when nobody can tell whether they were switched off', async () => {
  await setSetting('streets', false)
  const get = vi.spyOn(db.meta, 'get').mockRejectedValue(new Error('no storage'))
  expect([await readSetting('streets'), await readSetting('solid')]).toEqual([false, false])
  get.mockRestore()
  await setSetting('streets', true)
  expect(await readSetting('streets')).toBe(true)
})

it('deletes what the app kept under its old name too', async () => {
  const old = new Dexie('my-dashboard')
  old.version(1).stores({ days: 'date' })
  await old.table('days').put({ date: '2026-12-10', steps: 1 })
  old.close()
  await deleteEverything()
  await vi.waitFor(async () => expect(await Dexie.exists('my-dashboard')).toBe(false))
})

describe('what a shortcut can get wrong', () => {
  const days = ['2026-12-14T09:16:00+01:00', '2026-12-15T08:10:00+01:00']
  const steps = ['saved 2026-12-16T21:00:00+01:00', 'steps', ...days, 5000, 6000]

  it('a name that nobody knows leaves the measure above it alone', () => {
    const read = parseFile('health-2026-12-16.txt', [...steps, 'flights climbed', ...days, 4, 5].join('\n'))
    expect(read.days.map(d => d.steps)).toEqual([5000, 6000])
    expect(read.problems).toHaveLength(1)
  })

  it('a moment of saving that can’t be read is said, or the unfinished day would count', () => {
    expect(parseFile('health-2026-12-16.txt', ['saved 16 Dec 2026 at 21:00', ...steps.slice(1)].join('\n')).problems).toHaveLength(1)
    expect(parseFile('calendar-2026-12-16.txt', 'saved 16 Dec 2026 at 21:00\n2026-12-16 | 2026-12-16 | Holiday').problems).toHaveLength(1)
  })

  it('saves that were appended without a new line are still single ones', () => {
    const photos = ['2026-01-04T10:00:00+01:00 | 48.2082 | 16.3738', '2026-01-05T11:00:00+01:00 | 47.0707 | 15.4395', '2026-01-06T12:00:00+01:00 |  | ']
    const read = parseFile('photos-from-2026-01-04.txt', photos.join(''))
    expect(read.photos).toEqual({ count: 3, upTo: '2026-01-06' })
    expect(read.points.map(p => p.lon)).toEqual([16.3738, 15.4395])
    const saves = ['2026-12-16T08:00:00+01:00 | 48.2082 | 16.3738 | Vienna | battery 64 | event sleep', '2026-12-16T13:00:00+01:00 | 48.2300 | 16.4100 | Vienna']
    expect(parseFile('places-2026-12.txt', saves.join('')).points.map(p => [p.time.slice(11, 13), p.event])).toEqual([['08', 'sleep'], ['13', undefined]])
  })

  it('an hour with more than 60 minutes of one app, because each hour holds the whole day', () => {
    const read = parseFile('screentime-2026-12-15.txt', Array.from({ length: 24 }, (_, h) => `hour ${h}\nSafari (3h 10m)`).join('\n'))
    expect(read.screen).toEqual([])
    expect(read.problems[0]).toContain('60 minutes')
    expect(parseFile('screentime-2026-12-15.txt', 'hour 8\nSafari (1h)').problems).toEqual([])
    expect(parseFile('screentime-2026-12-15.txt', 'Safari (3h 10m)').screen).toHaveLength(1)
  })

  it('meters with a mark for thousands, and a year file that was kept twice', () => {
    expect(parseFile('health-2026-12-16.txt', 'distance m\n2026-12-15\n5,321').days[0]!.distanceKm).toBe(5.321)
    expect(parseFile('health-2025 2.txt', 'steps\n2025-01-01\n2025-01-02\n2025-01-03\n1\n2\n3').days[0]!.date).toBe('2025-01-01')
  })
})

it('skips an empty position in a track, and keeps the others', () => {
  const at = (hour: number, coordinates: unknown) => ({ type: 'Feature', geometry: { type: 'Point', coordinates }, properties: { timestamp: `2026-12-16T${String(hour).padStart(2, '0')}:00:00Z` } })
  const track = parseFile('2026-12-16.geojson', JSON.stringify({ features: [at(8, [16.37, 48.2]), at(9, [null, null]), at(10, [16.37, null]), at(11, ['16.4', '48.3']), at(12, [16.41, 48.23])] }))
  expect(track.points.map(p => [p.lat, p.lon])).toEqual([[48.2, 16.37], [48.23, 16.41]])
  expect(track.problems).toEqual([])
})
