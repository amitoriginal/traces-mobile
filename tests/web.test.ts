import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { checksum } from '../scripts/from-web.mjs'
import taken from '../web/commit.json'

it('counts by exactly the rules of the web app', () => {
  // Whoever has to correct a rule does that in the web app and takes it over, see docs/web-app.md.
  expect(checksum()).toBe(taken.checksum)
})

it('says in its notes up to which commit of the web app it is up to date', () => {
  const note = readFileSync(new URL('../docs/web-app.md', import.meta.url), 'utf8')
  const newest = note.split('|---|---|---|---|\n')[1].split('\n')[0]
  expect(newest).toContain(`\`${taken.commit.slice(0, 7)}\``)
  expect(newest).toContain(taken.subject)
})
