// What the rules make of the made-up person and the made-up files. scripts/look has the simulator and the emulator work out the same,
// each with the engine that runs on a phone, and holds it against these lines.
import '../src/engine'
import './english'
import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { linesOfFiles, linesOfPerson } from '../src/check/lines'

const folder = new URL('../web/test-data/Traces/', import.meta.url)

it('works out the made-up person as noted', async () => {
  await expect(linesOfPerson().join('\n')).toMatchFileSnapshot('expected/person.txt')
})

it('works out the made-up files as noted', async () => {
  const files = readdirSync(folder).sort().map(name => ({ name, text: readFileSync(new URL(name, folder), 'utf8') }))
  await expect((await linesOfFiles(files)).join('\n')).toMatchFileSnapshot('expected/files.txt')
})
