import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { deleteEverything, loadFiles, readStored, skipPlace, writeNote } from '../src/data/db'
import { toBackupText } from '../src/data/entries'
import { lastVisit } from '../src/stats/mapData'

// What an independent review found in the short Data tab and in the list below the Map, on 24 December 2026.

const file = (name: string, text: string) => new File([text], name, { lastModified: 1000 })
const monday = file('screentime-2026-12-14.txt', 'Safari (1h)')
const tuesday = file('screentime-2026-12-15.txt', 'Safari (2h)')
const empty = file('health-2019.txt', 'saved 2026-12-15T22:00:00Z\nsteps')

beforeEach(deleteEverything)

describe('what the question before deleting knows', () => {
  const load = (files: File[], whole = true) => loadFiles(files, { whole })

  it('says that days would be gone for good only when a file that brought some left the folder', async () => {
    await load([monday, tuesday])
    expect(await readStored()).toMatchObject({ filesGone: false, files: [{ name: 'screentime-2026-12-15.txt' }, { name: 'screentime-2026-12-14.txt' }] })
    // A single file that is chosen on its own says nothing about the folder.
    await load([monday], false)
    expect((await readStored()).filesGone).toBe(false)
    await load([tuesday])
    expect(await readStored()).toMatchObject({ filesGone: true, files: [{ name: 'screentime-2026-12-15.txt' }] })
    // It stays that way, because the days of that file are still here and only here.
    await load([tuesday])
    expect((await readStored()).filesGone).toBe(true)
  })

  it('doesn\'t mind a file without anything in it, nor a backup, whose entries are all here', async () => {
    const backup = file('backup.json', toBackupText({ areaNames: [], spotNames: [], dayNotes: [{ day: '2026-12-14', note: 'A walk' }], tripNames: [] }, '2026-12-14T20:00:00Z'))
    await load([monday, empty, backup])
    expect((await readStored()).files.map(f => f.found)).toEqual([expect.any(String), 'Nothing', expect.any(String)])
    await load([monday])
    expect((await readStored()).filesGone).toBe(false)
  })

  it('knows nothing any more once everything was deleted', async () => {
    await load([monday, tuesday])
    await load([tuesday])
    await writeNote('2026-12-15', 'A walk')
    await skipPlace({ lat: 48.2082, lon: 16.3738 })
    expect(await readStored()).toMatchObject({ filesGone: true, changedAt: expect.any(String), skipped: [{ lat: 48.2082, lon: 16.3738 }] })
    await deleteEverything()
    expect(await readStored()).toEqual({ files: [], filesGone: false, changedAt: undefined, backupAt: undefined, skipped: [] })
  })
})

it('says when a place was last visited in a year, and never that it was the last time at all', () => {
  const place = { lastDay: '2025-12-24' }
  expect(lastVisit(place, '2025')).toMatch(/^Last in 2025 on [^0-9]*24[^0-9]*$/)
  for (const range of [30, 90, 365, 'all'] as const) expect(lastVisit(place, range)).toMatch(/^Last on .*2025$/)
})
