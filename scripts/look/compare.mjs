// What a phone's engine worked out on the page Check, held against what the laptop did (tests/check.test.ts).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const linesOf = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n').trimEnd().split('\n')

/** Says what differs, and gives the number of lines that do. */
export function compare(folder) {
  let wrong = 0
  for (const name of ['person.txt', 'files.txt']) {
    const [found, wanted] = [join(folder, name), new URL(`../../tests/expected/${name}`, import.meta.url)]
    if (!existsSync(found)) {
      console.log(`${name} is missing, so the page Check never ended`)
      wrong++
      continue
    }
    const [here, there] = [linesOf(found), linesOf(wanted)]
    const differ = Array.from({ length: Math.max(here.length, there.length) }, (_, i) => i).filter(i => here[i] !== there[i])
    wrong += differ.length
    console.log(`${name}: ${differ.length ? `${differ.length} of ${there.length} lines differ` : `all ${there.length} lines are the same as on the laptop`}`)
    for (const i of differ.slice(0, 5)) console.log(`  line ${i + 1}\n    phone:  ${here[i]?.slice(0, 300)}\n    laptop: ${there[i]?.slice(0, 300)}`)
  }
  const times = join(folder, 'times.json')
  if (existsSync(times)) console.log(`Ten years, in milliseconds: ${readFileSync(times, 'utf8')}`)
  return wrong
}
