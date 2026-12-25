import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { beforeEach, describe, expect, it } from 'vitest'
import { backupSaved, chooseHome, db, deleteEverything, loadFiles, markDay, nameSpot, nameTrip, readEntries, readHome, readLoaded, readSkipped, skipPlace, writeNote } from '../src/data/db'
import { READER } from '../src/data/parse'
import { formatDay } from '../src/data/dates'
import { countEntries } from '../src/data/entries'
import { readSetting, setSetting } from '../src/data/settings'

const file = (name: string, text: string) => new File([text], name)

const storedScreen = async () => (await readLoaded()).screen

beforeEach(deleteEverything)

it('loads a whole folder, and loading it again changes nothing', async () => {
  const folder = [
    file('health-2026-12-15.txt', 'saved 2026-12-15T22:00:00Z\nsteps\n2026-12-08\n2026-12-15\n8400\n7000'),
    file('health-2026-12-16.txt', 'saved 2026-12-16T22:00:00Z\nsteps\n2026-12-08\n2026-12-16\n1900\n5321'),
    file('location.txt', '2026-12-16T08:00:00Z | 38.72 | -9.14 | Lisbon\n2026-12-16T13:00:00Z | 38.74 | -9.15 | Lisbon'),
    file('screentime-2026-12-15.txt', 'Safari (1h 35m)\nMail (12m)'),
    file('shopping.pdf', 'x'),
  ]
  const first = await loadFiles(folder)
  expect(first).toMatchObject({ ours: 4, filesRead: 4, daysFound: 3, placesAdded: 2, screenDays: 1, problems: [] })
  expect((await db.days.get('2026-12-08'))?.steps).toBe(8400)
  expect((await db.meta.get('savedAt'))?.value).toBe('2026-12-16T22:00:00Z')

  const again = await loadFiles(folder)
  expect(again).toMatchObject({ filesRead: 0, skipped: 4, placesAdded: 0 })
  expect([await db.days.count(), await db.points.count(), (await storedScreen()).length]).toEqual([3, 2, 2])
})

describe('loading again', () => {
  const saved = (name: string, text: string, lastModified: number) => new File([text], name, { lastModified })
  const places = (lines: number, at: number) => saved('places-2026-12.txt', Array.from({ length: lines }, (_, i) => `2026-12-16T0${i}:00:00Z | 38.72 | -9.14 | Lisbon`).join('\n'), at)

  it('skips files that haven\'t changed, and reads one again once it grows or is saved again', async () => {
    const screen = saved('screentime-2026-12-15.txt', 'Safari (1h)', 1000)
    expect(await loadFiles([places(1, 1000), screen])).toMatchObject({ filesRead: 2, skipped: 0 })
    expect(await loadFiles([places(1, 1000), screen])).toMatchObject({ filesRead: 0, skipped: 2 })
    expect(await loadFiles([places(2, 2000), screen])).toMatchObject({ filesRead: 1, skipped: 1, placesAdded: 1 })
    // Saved again with the same size: only the moment of its last change tells, and it is enough.
    expect(await loadFiles([saved('screentime-2026-12-15.txt', 'Safari (2h)', 3000)])).toMatchObject({ filesRead: 1, skipped: 0 })
    expect((await storedScreen()).map(r => r.seconds)).toEqual([7200])
  })

  it('reads every file when asked, after the reader changed, or without a moment of change', async () => {
    await loadFiles([places(1, 1000)])
    expect(await loadFiles([places(1, 1000)], { again: true })).toMatchObject({ filesRead: 1, skipped: 0 })
    await db.files.update('places-2026-12.txt', { reader: READER - 1 })
    expect(await loadFiles([places(1, 1000)])).toMatchObject({ filesRead: 1, skipped: 0 })
    const timeless = { name: 'places-2026-12.txt', size: places(1, 0).size, text: () => places(1, 0).text() }
    expect(await loadFiles([timeless])).toMatchObject({ filesRead: 1, skipped: 0 })
    expect(await loadFiles([timeless])).toMatchObject({ filesRead: 1, skipped: 0 })
  })

  it('forgets the files that are gone from a whole folder, and keeps what they added', async () => {
    const screen = saved('screentime-2026-12-15.txt', 'Safari (1h)', 1000)
    const names = async () => (await db.files.toArray()).map(f => f.name).sort()
    await loadFiles([places(1, 1000), screen], { whole: true })
    await loadFiles([places(1, 1000)], { whole: true })
    expect(await names()).toEqual(['places-2026-12.txt'])
    expect(await storedScreen()).toHaveLength(1)
    // Chosen files are not a whole folder, so nothing is forgotten.
    await loadFiles([screen])
    await loadFiles([places(1, 1000)])
    expect(await names()).toEqual(['places-2026-12.txt', 'screentime-2026-12-15.txt'])
  })

  it('notes when the whole folder was loaded, because a single file says nothing about the others', async () => {
    await loadFiles([places(1, 1000)])
    expect(await db.meta.get('loadedAt')).toBeUndefined()
    await loadFiles([new File(['x'], 'shopping.pdf')], { whole: true })
    expect(await db.meta.get('loadedAt')).toBeUndefined()
    await loadFiles([places(1, 1000)], { whole: true })
    expect(Date.now() - Date.parse((await db.meta.get('loadedAt'))!.value)).toBeLessThan(5000)
  })

  it('says up to which day a file of photos goes, so a run that stopped halfway can go on from there', async () => {
    // As Save photos year writes it, photo by photo. The last ones have no location, and one camera is years ahead.
    const line = (day: string, hour: number) => `${day}T${String(hour).padStart(2, '0')}:00:00 | 48.2082 | 16.3738`
    const year = (lines: string[], at: number) => saved('photos-from-2026-01-01.txt', lines.join('\n') + '\n', at)
    const half = [line('2026-01-04', 10), line('2026-02-11', 12), line('2026-03-02', 9), '2026-03-05T18:00:00 |  | ', line('2099-01-01', 12)]
    const found = async () => (await db.files.get('photos-from-2026-01-01.txt'))?.found.replaceAll('\u00a0', ' ')
    const upTo = (day: string) => `up to ${formatDay(day, { day: 'numeric', month: 'short', year: 'numeric' })}`
    expect(await loadFiles([year(half, 1000)])).toMatchObject({ filesRead: 1, placesAdded: 0, photosAdded: 4, problems: [] })
    // The one of 5 March has no location, but it is saved, so the next run doesn't need it. The one of 2099 is no day to go on from.
    expect(await found()).toBe(`5 photos, ${upTo('2026-03-05')}`)
    // Started again from an earlier day, the same photos come once more. Each of them still counts once.
    expect(await loadFiles([year(half, 1000), saved('photos-from-2026-03-02.txt', [line('2026-03-02', 9), '2026-03-05T18:00:00 |  | ', line('2026-07-20', 15)].join('\n'), 2000)])).toMatchObject({ filesRead: 1, skipped: 1, photosAdded: 1, problems: [] })
    // And so they do when the same day was typed twice, and the file has them twice.
    expect(await loadFiles([year([...half, ...half, line('2026-04-01', 8)], 3000)])).toMatchObject({ filesRead: 1, photosAdded: 1, problems: [] })
    expect(await db.points.count()).toBe(6)
  })

  it('tells how far it has come, and when it stores what it found', async () => {
    const told: string[] = []
    await loadFiles([places(1, 1000), saved('screentime-2026-12-15.txt', 'Safari (1h)', 1000)], { onProgress: p => told.push(`${p.done}/${p.total}${p.storing ? ' storing' : ''}`) })
    expect(told).toEqual(['0/2', '2/2', '2/2 storing'])
  })

  it('tries a file again that stayed closed, but not one with a problem, or an older copy would win', async () => {
    let isOpen = false
    const text = 'Safari (1h)'
    const closed = { name: 'screentime-2026-12-14.txt', size: 11, lastModified: 1000, text: () => (isOpen ? Promise.resolve(text) : Promise.reject(new Error('still in the cloud'))) }
    const older = saved('screentime-2026-12-15.txt', 'Safari (10m)\nSafari (3 xyz)', 1000)
    const newer = saved('screentime-2026-12-15 2.txt', 'Safari (2h)', 2000)
    const seconds = async () => (await storedScreen()).map(r => [r.date, r.seconds])
    expect(await loadFiles([closed, older, newer])).toMatchObject({ filesRead: 2, skipped: 0 })
    expect(await seconds()).toEqual([['2026-12-15', 7200]])
    isOpen = true
    expect(await loadFiles([closed, older, newer])).toMatchObject({ filesRead: 1, skipped: 2 })
    expect(await seconds()).toEqual([['2026-12-14', 3600], ['2026-12-15', 7200]])
  })

  it('says what is wrong with a file once, and again when the app finds something new in it', async () => {
    const odd = saved('screentime-2026-12-15.txt', 'Safari (1h)\nMail (3 xyz)', 1000)
    expect((await loadFiles([odd])).problems).toHaveLength(1)
    expect((await loadFiles([odd])).problems).toEqual([])
    // Whoever asks for everything again hears everything again.
    expect((await loadFiles([odd], { again: true })).problems).toHaveLength(1)
    // The version before this one read the same file and saw nothing wrong with it.
    await db.files.update(odd.name, { reader: 0, problems: [] })
    expect((await loadFiles([odd])).problems).toMatchObject([{ name: odd.name }])
  })

  it('reads everything after the data was deleted', async () => {
    await loadFiles([places(1, 1000)])
    await deleteEverything()
    expect(await loadFiles([places(1, 1000)])).toMatchObject({ filesRead: 1, skipped: 0, placesAdded: 1 })
  })
})

it('replaces a Screen Time day when its file is saved again', async () => {
  await loadFiles([file('screentime-2026-12-15.txt', 'Safari (1h)\nMail (12m)')])
  await loadFiles([file('screentime-2026-12-15.txt', 'Safari (2h)')])
  expect(await storedScreen()).toEqual([{ date: '2026-12-15', app: 'Safari', seconds: 7200 }])
})

it('keeps good files when one cannot be opened', async () => {
  const broken = { name: 'location.txt', size: 10, text: () => Promise.reject(new Error('not available')) }
  const result = await loadFiles([broken, file('health-2026-12-16.txt', 'steps\n2026-12-16\n5321')])
  expect(result.filesRead).toBe(1)
  expect(result.problems[0].text).toContain('syncing')
  expect(await db.days.count()).toBe(1)
})

it('remembers which places need no name, until the data is deleted', async () => {
  expect(await readSkipped()).toEqual([])
  await skipPlace({ lat: 46.2, lon: 6.1 })
  await skipPlace({ lat: 46.3, lon: 6.2 })
  expect(await readSkipped()).toEqual([{ lat: 46.2, lon: 6.1 }, { lat: 46.3, lon: 6.2 }])
  // Skipping is no change to the names and notes, so it asks for no new backup.
  expect(await db.meta.get('entriesChangedAt')).toBeUndefined()
  await deleteEverything()
  expect(await readSkipped()).toEqual([])
})

it('remembers the home city, and forgets it together with the data', async () => {
  expect(await readHome()).toBeUndefined()
  await chooseHome({ lat: 46.2044, lon: -6.1432 })
  await setSetting('solid', true)
  expect(await readHome()).toEqual({ lat: 46.2044, lon: -6.1432 })
  await deleteEverything()
  expect(await readHome()).toBeUndefined()
  // A choice about the app itself says nothing about the person, so it stays.
  expect(await readSetting('solid')).toBe(true)
  await setSetting('solid', false)
})

describe('names and notes', () => {
  const backup = (name: string, savedAt: string, note: string) => file(name, JSON.stringify({
    backup: 'Traces', version: 1, savedAt, home: { lat: 38.72, lon: -9.14 },
    places: [{ id: 'flat', lat: 38.72, lon: -9.14, name: 'Flat', kind: 'home' }], areas: [], days: [{ day: '2026-12-16', note }], trips: [],
  }))

  it('come back from a backup, but never over a newer change', async () => {
    const first = await loadFiles([backup('backup.json', '2026-12-16T21:00:00Z', 'Moved in.')])
    expect(first.backup).toEqual({ used: true, joined: false, savedAt: '2026-12-16T21:00:00Z', entries: '1 place name, your home city and 1 note' })
    expect((await readEntries()).spotNames).toEqual([{ id: 'flat', lat: 38.72, lon: -9.14, name: 'Flat', kind: 'home' }])
    expect(await readHome()).toEqual({ lat: 38.72, lon: -9.14 })

    await writeNote('2026-12-16', 'Moved in. Boxes everywhere.')
    // The Data tab asks for a new backup now, so nothing has to be said about this one.
    expect((await loadFiles([backup('backup.json', '2026-12-16T21:00:00Z', 'Moved in.')])).backup).toBeUndefined()
    expect((await db.dayNotes.get('2026-12-16'))?.note).toBe('Moved in. Boxes everywhere.')
    await backupSaved(new Date().toISOString())
    // An older one says that the last backup never reached the folder.
    expect((await loadFiles([backup('backup.json', '2026-12-16T21:00:00Z', 'Moved in.')])).backup?.used).toBe(false)
    expect((await db.dayNotes.get('2026-12-16'))?.note).toBe('Moved in. Boxes everywhere.')
  })

  it('say nothing about a backup that is already in place', async () => {
    expect((await loadFiles([backup('backup.json', '2026-12-16T21:00:00Z', 'Moved in.')])).backup?.used).toBe(true)
    expect((await loadFiles([backup('backup.json', '2026-12-16T21:00:00Z', 'Moved in.')])).backup).toBeUndefined()
    await writeNote('2026-12-17', 'Unpacked.')
    // Saved after that change, as the Save a backup button does.
    const savedAt = new Date(Date.now() + 1000).toISOString()
    await backupSaved(savedAt)
    expect((await loadFiles([backup('backup.json', savedAt, 'Moved in.')])).backup).toBeUndefined()
    expect((await db.dayNotes.get('2026-12-17'))?.note).toBe('Unpacked.')
  })

  it('come from the newest backup when both copies were kept', async () => {
    await loadFiles([backup('backup 2.json', '2026-12-17T08:00:00Z', 'Newer'), backup('backup.json', '2026-12-16T21:00:00Z', 'Older')])
    expect((await db.dayNotes.get('2026-12-16'))?.note).toBe('Newer')
  })

  it('are deleted with the loaded data, and the next load brings them back', async () => {
    await loadFiles([backup('backup.json', '2026-12-16T21:00:00Z', 'Moved in.')])
    await deleteEverything()
    expect(countEntries(await readEntries())).toBe(0)
    expect(await db.meta.get('entriesChangedAt')).toBeUndefined()
    expect((await loadFiles([backup('backup.json', '2026-12-16T21:00:00Z', 'Moved in.')])).backup?.used).toBe(true)
  })

  it('remove a day once it has neither a note nor a mark', async () => {
    await writeNote('2026-12-10', 'Ice skating.')
    await markDay('2026-12-10', 'holiday')
    await writeNote('2026-12-10', '   ')
    expect(await db.dayNotes.get('2026-12-10')).toEqual({ day: '2026-12-10', mark: 'holiday' })
    await markDay('2026-12-10', undefined)
    expect(await db.dayNotes.get('2026-12-10')).toBeUndefined()
    expect((await db.meta.get('entriesChangedAt'))?.value).toBeTruthy()
  })

  it('keep one name for each trip, and the kind of a place', async () => {
    await nameTrip({ from: '2026-11-13', to: '2026-11-16' }, 'Vienna')
    await nameTrip({ from: '2026-11-12', to: '2026-11-16' }, 'Vienna, the conference')
    expect(await db.tripNames.toArray()).toEqual([{ day: '2026-11-12', name: 'Vienna, the conference' }])
    await nameSpot({ id: 'office', lat: 38.72, lon: -9.14 }, 'Office', 'work')
    expect(await db.spotNames.toArray()).toEqual([{ id: 'office', lat: 38.72, lon: -9.14, name: 'Office', kind: 'work' }])
  })

  it('take a place\'s name away again when it is empty, and leave others alone', async () => {
    await nameSpot({ id: 'office', lat: 38.72, lon: -9.14 }, 'Work', 'work')
    await nameSpot({ id: 'gym', lat: 38.75, lon: -9.14 }, 'Gym', 'sport')
    await nameSpot({ id: 'office', lat: 38.72, lon: -9.14 }, '')
    expect((await db.spotNames.toArray()).map(n => n.name)).toEqual(['Gym'])
  })
})

it('keeps everything else when the table of hidden days goes, which the version of 23 December had', async () => {
  db.close()
  await Dexie.delete('traces')
  const before = new Dexie('traces')
  before.version(4).stores({ days: 'date', points: 'key, day', screen: '[date+app], date', files: 'name', areaNames: 'id', meta: 'key', events: 'key, day', spotNames: 'id', dayNotes: 'day', tripNames: 'day', hidden: 'id' })
  await before.open()
  await before.table('days').put({ date: '2026-12-16', steps: 5321 })
  await before.table('points').put({ key: 'p', time: '2026-12-16T08:00:00Z', day: '2026-12-16', lat: 38.72, lon: -9.14, source: 'log' })
  const hours = [{ date: '2026-12-15', app: 'Maps', seconds: 60, byHour: [60] }, { date: '2026-12-16', app: 'Mail', seconds: 720 }, { date: '2026-12-16', app: 'Safari', seconds: 90 }]
  await before.table('screen').bulkPut(hours)
  // From a shortcut that looked up the whole day for each hour. Such a file is refused by now.
  await before.table('screen').bulkPut([{ date: '2026-12-14', app: 'Mail', seconds: 60, byHour: [60] }, { date: '2026-12-14', app: 'Maps', seconds: 7260, byHour: [60, 7200] }])
  await before.table('files').put({ name: 'location.txt', kind: 'location', found: '1 save', problems: [], loadedAt: 1 })
  await before.table('spotNames').put({ id: 'office', lat: 38.72, lon: -9.14, name: 'Office', kind: 'work' })
  await before.table('dayNotes').put({ day: '2026-12-16', note: 'A walk' })
  await before.table('hidden').put({ id: '38.7,-9.1', kind: 'area', lat: 38.72, lon: -9.14 })
  before.close()
  await db.open()
  for (const gone of ['hidden', 'screen']) expect([...db.backendDB().objectStoreNames]).not.toContain(gone)
  expect(await storedScreen()).toEqual(hours)
  expect(await db.days.toArray()).toEqual([{ date: '2026-12-16', steps: 5321 }])
  expect(await Promise.all([db.points.count(), db.files.count()])).toEqual([1, 1])
  expect(await readEntries()).toEqual({ areaNames: [], spotNames: [{ id: 'office', lat: 38.72, lon: -9.14, name: 'Office', kind: 'work' }], dayNotes: [{ day: '2026-12-16', note: 'A walk' }], tripNames: [] })
})
