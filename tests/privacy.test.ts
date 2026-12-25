import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import app from '../app.json'
import { dependencies } from '../package.json'

const root = fileURLToPath(new URL('..', import.meta.url))
const code = ['src', 'modules', 'app-intents'].flatMap(folder => readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && /\.(tsx?|kt|swift|xml|gradle|podspec)$/.test(f.name)).map(f => join(f.parentPath, f.name)))

// The app promises that days are never uploaded and that no one is tracked. These rules hold it to that.

it('names no other address than the street map, and the two that are opened in the browser', () => {
  const found = code.flatMap(file => [...readFileSync(file, 'utf8').matchAll(/https?:\/\/[^\s'"`)]+/g)].map(([address]) => address))
  // The first two only name kinds of XML, and the next one is this repository.
  const known = ['http://schemas.android.com/', 'https://github.com/amitoriginal/traces-mobile', 'https://tiles.openfreemap.org/', 'https://www.openmaptiles.org/', 'https://www.openstreetmap.org/copyright']
  expect(code.length).toBeGreaterThan(50)
  expect(found.filter(address => !known.some(k => address.startsWith(k)))).toEqual([])
})

it('has nothing in it that reports to someone or that loads new code by itself', () => {
  expect(Object.keys(dependencies).filter(name => /updates|insights|observe|analytics|sentry|firebase|bugsnag|amplitude|segment|notifications|ads/.test(name))).toEqual([])
})

it('stays out of the backup of the phone in the cloud', () => {
  expect(app.expo.android.allowBackup).toBe(false)
  const swift = readFileSync(join(root, 'modules/traces-collector/ios/SavedFiles.swift'), 'utf8')
  expect(swift.match(/isExcludedFromBackup = true/g)?.length).toBeGreaterThan(0)
})
