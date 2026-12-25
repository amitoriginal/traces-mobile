import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { chooseHome, db, deleteEverything, loadFiles, markDay, nameArea, nameSpot, nameTrip, readEntries, readHome, readLoaded, readStored, writeNote } from '../src/data/db'
import { toBackupText } from '../src/data/entries'
import type { Entries } from '../src/data/types'

const file = (name: string, text: string, lastModified = 1000) => new File([text], name, { lastModified })
const NONE: Entries = { areaNames: [], spotNames: [], dayNotes: [], tripNames: [] }
const ALL: Entries = {
  home: { lat: 48.2, lon: 16.37 },
  areaNames: [{ id: '47.1,15.4', lat: 47.07, lon: 15.44, name: 'Grandma' }],
  spotNames: [{ id: 'a', lat: 48.2, lon: 16.37, name: 'Flat', kind: 'home' }],
  dayNotes: [{ day: '2026-12-10', note: 'Ice skating', mark: 'holiday' }],
  tripNames: [{ day: '2026-11-13', name: 'Graz' }],
}

beforeEach(deleteEverything)

describe('a backup in the folder', () => {
  it('brings back every kind of entry, and takes away what it does not have', async () => {
    await writeNote('2026-12-01', 'Older')
    await nameTrip({ from: '2026-10-01', to: '2026-10-02' }, 'Older trip')
    // Both are in a backup already, and the one in the folder is from another phone.
    await db.meta.bulkPut([{ key: 'entriesChangedAt', value: '2026-12-01T08:00:00Z' }, { key: 'backupSavedAt', value: '2026-12-01T09:00:00Z' }])
    await loadFiles([file('backup.json', toBackupText(ALL, '2026-12-17T08:00:00Z'))])
    expect(await readEntries()).toEqual(ALL)
    expect(await readStored()).toMatchObject({ changedAt: '2026-12-17T08:00:00Z', backupAt: '2026-12-17T08:00:00Z' })
    // The next one is newer and has no home city any more.
    await loadFiles([file('backup.json', toBackupText({ ...NONE, tripNames: ALL.tripNames }, '2026-12-18T08:00:00Z'), 2000)])
    expect(await readEntries()).toEqual({ ...NONE, tripNames: ALL.tripNames })
    expect(await readHome()).toBeUndefined()
  })

  it('never takes the place of anything that was entered since, whatever it was', async () => {
    const enter: Record<string, () => Promise<unknown>> = {
      note: () => writeNote('2026-12-16', 'New'),
      mark: () => markDay('2026-12-16', 'sick'),
      place: () => nameSpot({ id: 'x', lat: 48.23, lon: 16.41 }, 'Office', 'work'),
      area: () => nameArea({ id: 'y', lat: 47.07, lon: 15.44 }, 'New town'),
      trip: () => nameTrip({ from: '2026-11-13', to: '2026-11-14' }, 'New trip'),
      home: () => chooseHome({ lat: 47.07, lon: 15.44 }),
    }
    for (const [what, write] of Object.entries(enter)) {
      await deleteEverything()
      await loadFiles([file('backup.json', toBackupText(ALL, '2026-12-17T08:00:00Z'))])
      await write()
      const entered = await readEntries()
      const { backup } = await loadFiles([file('backup 2.json', toBackupText(ALL, '2026-12-17T09:00:00Z'))])
      expect([what, backup?.joined]).toEqual([what, true])
      const inOrder = (entries: Entries) => Object.fromEntries(Object.entries(entries).map(([kind, list]) => [kind, Array.isArray(list) ? list.map(e => JSON.stringify(e)).sort() : list]))
      expect(inOrder(await readEntries()), what).toEqual(inOrder(entered))
    }
  })
})

describe('storing', () => {
  it('keeps a photo with the time of the place where it was taken, also when that lies farther east', async () => {
    // Taken in Tbilisi at six in the evening, and written down again at home in Vienna, where that was three o'clock.
    const there = file('photos-2026-12-13.txt', '2026-12-12T18:00:00+04:00 | 41.7151 | 44.8271')
    const home = file('photos-2026-12-20.txt', '2026-12-12T15:00:00+01:00 | 41.7151 | 44.8271')
    for (const order of [[there, home], [home, there]]) {
      await deleteEverything()
      for (const f of order) await loadFiles([f], { again: true })
      expect((await db.points.toArray()).map(p => p.time)).toEqual(['2026-12-12T18:00:00+04:00'])
    }
  })

  it('forgets a meeting that was moved or canceled, and says what a file held', async () => {
    const calendar = (day: string, lines: string[]) => file(`calendar-${day}.txt`, [`saved ${day}T21:00:00Z`, ...lines].join('\n'), Date.parse(day))
    const meeting = (day: string, hour: string, title: string) => `${day}T${hour}:00:00Z | ${day}T${hour}:30:00Z | ${title}`
    await loadFiles([calendar('2026-12-10', [meeting('2026-12-07', '09', 'A'), meeting('2026-12-08', '09', 'Moved'), meeting('2026-12-09', '09', 'Canceled'), meeting('2026-12-10', '09', 'Today')])])
    await loadFiles([calendar('2026-12-11', [meeting('2026-12-07', '09', 'A'), meeting('2026-12-08', '14', 'Moved'), meeting('2026-12-10', '09', 'Today'), meeting('2026-12-11', '09', 'New')])])
    expect((await db.events.toArray()).map(e => `${e.start.slice(8, 13)} ${e.title}`).sort()).toEqual(['07T09 A', '08T14 Moved', '10T09 Today', '11T09 New'])
    await loadFiles([file('health-2026-12-16.txt', 'saved 2026-12-16T21:00:00Z\nsteps\n2026-12-15\n2026-12-16\n1\n2'), file('backup.json', toBackupText(ALL, '2026-12-17T08:00:00Z'))])
    const found = Object.fromEntries((await db.files.toArray()).map(f => [f.name, f.found]))
    expect(found).toMatchObject({ 'health-2026-12-16.txt': '2 days', 'calendar-2026-12-11.txt': '4 events', 'backup.json': '6 entries' })
    // An older steps file never sets back when the newest one was saved.
    await loadFiles([file('health-2026-12-14.txt', 'saved 2026-12-14T21:00:00Z\nsteps\n2026-12-14\n3')])
    expect((await db.meta.get('savedAt'))?.value).toBe('2026-12-16T21:00:00Z')
  })
})

it('joins a note with the mark that the other side has for the same day', async () => {
  const from = (...dayNotes: Entries['dayNotes']) => [file('backup.json', toBackupText({ ...NONE, dayNotes }, '2026-12-17T08:00:00Z'))]
  await markDay('2026-12-16', 'sick')
  await writeNote('2026-12-15', 'Written here')
  await loadFiles(from({ day: '2026-12-16', note: 'Fever, stayed in bed' }, { day: '2026-12-15', note: 'Written there', mark: 'leave' }))
  const { dayNotes } = await readEntries()
  // Of two notes for one day the later one counts.
  expect(dayNotes).toEqual([{ day: '2026-12-15', note: 'Written here', mark: 'leave' }, { day: '2026-12-16', note: 'Fever, stayed in bed', mark: 'sick' }])
})

it('keeps the kind of a place that the other side only knows by its name', async () => {
  await nameSpot({ id: 'a', lat: 48.23, lon: 16.41 }, 'Gym')
  await loadFiles([file('backup.json', toBackupText({ ...NONE, spotNames: [{ id: 'b', lat: 48.2301, lon: 16.4101, name: 'Old gym', kind: 'sport' }] }, '2026-12-17T08:00:00Z'))])
  expect((await readEntries()).spotNames.map(s => [s.name, s.kind])).toEqual([['Gym', 'sport']])
})

describe('reading a folder', () => {
  const places = (lines: number, lastModified: number) => file('places-2026-12.txt', Array.from({ length: lines }, (_, i) => `2026-12-16T0${i}:00:00 | 48.${i}082 | 16.3738`).join('\n'), lastModified)

  it('reads a file again that grew within the same second', async () => {
    await loadFiles([places(1, 1000)])
    expect(await loadFiles([places(3, 1000)])).toMatchObject({ filesRead: 1, skipped: 0, placesAdded: 2 })
    expect(await loadFiles([places(3, 1000)])).toMatchObject({ filesRead: 0, skipped: 1 })
  })

  it('says what is wrong with a file that is too large or stays closed, and takes the others', async () => {
    const large = Object.defineProperty(file('photos-2026-12-13.txt', ''), 'size', { value: 41_000_000 })
    const closed = { name: 'health-2026-12-16.txt', size: 20, lastModified: 1000, text: () => Promise.reject(new Error('still in the cloud')) }
    const { problems, filesRead, placesAdded } = await loadFiles([large, closed, places(2, 1000)])
    expect([filesRead, placesAdded]).toEqual([1, 2])
    expect(problems.map(p => [p.name, p.text]).sort()).toEqual([
      ['health-2026-12-16.txt', 'This file could not be opened. It may still be syncing from iCloud.'],
      ['photos-2026-12-13.txt', 'This file is too large to read here (over 40 MB).'],
    ])
    expect((await db.files.toArray()).map(f => [f.name, f.problems.length])).toEqual([['health-2026-12-16.txt', 1], ['photos-2026-12-13.txt', 1], ['places-2026-12.txt', 0]])
  })

  it('keeps the apps of a day by name, with their hours where a file has them', async () => {
    await loadFiles([file('screentime-2026-12-15.txt', 'hour 8\nSafari (10m)\nMail (5m)'), file('screentime-2026-12-16.txt', 'Safari (1h)\nMail (12m)')])
    const { screen } = await readLoaded()
    expect(screen.map(r => [r.date, r.app, r.seconds, r.byHour?.[8]])).toEqual([['2026-12-15', 'Mail', 300, 300], ['2026-12-15', 'Safari', 600, 600], ['2026-12-16', 'Mail', 720, undefined], ['2026-12-16', 'Safari', 3600, undefined]])
    expect(Object.keys(screen[2]!)).not.toContain('byHour')
  })
})
