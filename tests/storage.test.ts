import { beforeEach, expect, it, vi } from 'vitest'
import { chooseHome, db, deleteEverything, loadFiles, readLoaded, readNames, readNotes, writeNote } from '@web/data/db'
import { readSetting, setSetting } from '@web/data/settings'
import { watch } from '../src/storage/changes'

const places = { name: 'places-2026-12.txt', size: 60, text: async () => '2026-12-16T08:00:00+01:00 | 48.2082 | 16.3738 | Vienna' }
/** Asks a question and counts the answers. */
async function listen<T>(ask: () => Promise<T>) {
  const answers: T[] = []
  const stop = watch(ask, answer => answers.push(answer))
  await vi.waitFor(() => expect(answers).toHaveLength(1))
  return { answers, stop }
}
const settled = () => new Promise(done => { setTimeout(done, 20) })

beforeEach(deleteEverything)

it('answers again only when something changed that was read', async () => {
  const [loaded, names, notes, streets] = [await listen(readLoaded), await listen(readNames), await listen(readNotes), await listen(() => readSetting('streets'))]
  await writeNote('2026-12-16', 'First snow')
  await settled()
  // A note must not make the app read and work out everything again that came from files.
  expect([loaded, names, notes, streets].map(l => l.answers.length)).toEqual([1, 1, 2, 1])
  await chooseHome({ lat: 48.2, lon: 16.4 })
  await setSetting('streets', false)
  await settled()
  expect([loaded, names, notes, streets].map(l => l.answers.length)).toEqual([1, 2, 2, 2])
  expect(streets.answers.at(-1)).toBe(false)
  await setSetting('streets', true)
  for (const l of [loaded, names, notes, streets]) l.stop()
})

it('answers once for a whole load, and nothing after someone stopped listening', async () => {
  const loaded = await listen(readLoaded)
  await loadFiles([places], { whole: true })
  await settled()
  expect(loaded.answers.map(l => l.points.length)).toEqual([0, 1])
  loaded.stop()
  await deleteEverything()
  await settled()
  expect(loaded.answers).toHaveLength(2)
})

it('stores all of a change or nothing', async () => {
  const notes = await listen(readNotes)
  const seen: unknown[] = []
  let stop = () => {}
  await expect(db.transaction('rw', db.dayNotes, async () => {
    await db.dayNotes.put({ day: '2026-12-16', note: 'Half' })
    // A page that opens just now looks in the middle of it.
    stop = watch(readNotes, answer => seen.push(answer))
    await settled()
    throw new Error('The phone is full')
  })).rejects.toThrow('full')
  await settled()
  expect(await readNotes()).toEqual([])
  expect(notes.answers.at(-1)).toEqual([])
  expect(seen.at(-1)).toEqual([])
  // And the next change works as if nothing had happened.
  await writeNote('2026-12-16', 'Whole')
  expect((await readNotes()).map(n => n.note)).toEqual(['Whole'])
  notes.stop()
  stop()
})

it('keeps rows in the order of their keys, and finds the days between two others', async () => {
  await db.days.bulkPut(['2026-12-16', '2025-01-02', '2026-02-10'].map(date => ({ date, steps: 1 })))
  expect((await db.days.toArray()).map(d => d.date)).toEqual(['2025-01-02', '2026-02-10', '2026-12-16'])
  await db.points.bulkPut([{ key: 'b', day: '2026-12-15' }, { key: 'a', day: '2026-12-16' }, { key: 'c', day: '2026-12-18' }].map(p => ({ ...p, time: '', lat: 0, lon: 0, source: 'log' as const })))
  expect((await db.points.where('day').between('2026-12-15', '2026-12-16', true, true).toArray()).map(p => p.key)).toEqual(['b', 'a'])
})
