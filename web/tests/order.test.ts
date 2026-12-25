import 'fake-indexeddb/auto'
import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { db, deleteEverything, loadFiles, readLoaded } from '../src/data/db'

const folder = new URL('../test-data/Traces/', import.meta.url)
const files = readdirSync(folder).sort().map((name, i) => new File([readFileSync(new URL(name, folder))], name, { lastModified: 1000 + i }))

/** Everything that is stored, except when and in what order it was read. */
async function stored() {
  const rows = (list: object[]) => list.map(r => JSON.stringify(r, Object.keys(r).sort())).sort()
  const { days, points, screen, events } = await readLoaded()
  return { days: rows(days), points: rows(points), screen: rows(screen), events: rows(events), notes: rows(await db.dayNotes.toArray()) }
}

it('comes to the same, whatever the order and however many files come at once', async () => {
  await loadFiles(files)
  const whole = await stored()
  expect(whole.days.length).toBeGreaterThan(30)
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let round = 0; round < 6; round++) {
    await deleteEverything()
    const mixed = files.map(f => ({ f, r: random() })).sort((a, b) => a.r - b.r).map(x => x.f)
    while (mixed.length) await loadFiles(mixed.splice(0, 1 + Math.floor(random() * 25)))
    expect(await stored()).toEqual(whole)
  }
})
