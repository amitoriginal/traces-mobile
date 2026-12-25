import { describe, expect, it } from 'vitest'
import { countEntries, describeEntries, nameWithKind, parseBackup, toBackupText } from '../src/data/entries'
import type { Entries } from '../src/data/types'

const ENTRIES: Entries = {
  home: { lat: 47.37, lon: 8.54 },
  spotNames: [
    { id: '47.3700,8.5400', lat: 47.37, lon: 8.54, name: 'Flat', kind: 'home' },
    { id: '47.3900,8.5100', lat: 47.39, lon: 8.51, name: 'Office', kind: 'work' },
  ],
  areaNames: [{ id: '46.2,6.2', lat: 46.2, lon: 6.15, name: 'Home town' }],
  dayNotes: [{ day: '2026-12-10', note: 'Ice skating.\nHot chocolate after.', mark: 'holiday' }, { day: '2026-12-11', mark: 'sick' }],
  tripNames: [{ day: '2026-11-13', name: 'Vienna, the conference' }],
}

const backupOf = (fields: object) => JSON.stringify({ backup: 'Traces', version: 1, savedAt: '2026-12-18T12:00:00Z', ...fields })

describe('the name of a place when its kind is picked', () => {
  it('stays when the person gave it one', () => {
    expect(nameWithKind('Canal flat', undefined, 'home')).toBe('Canal flat')
    expect(nameWithKind('Canal flat', 'home', 'work')).toBe('Canal flat')
    expect(nameWithKind('Canal flat', 'home', undefined)).toBe('Canal flat')
  })

  it('is the kind when there is none, also after another pick, and goes again with None', () => {
    expect(nameWithKind('', undefined, 'work')).toBe('Work')
    expect(nameWithKind('', 'work', 'sport')).toBe('Sport')
    expect(nameWithKind('', 'sport', undefined)).toBe('')
  })

  it('follows the kind when it only says the old one, but a typed name is never taken away', () => {
    expect(nameWithKind('work', 'work', 'sport')).toBe('Sport')
    expect(nameWithKind('Work', 'work', undefined)).toBe('Work')
    expect(nameWithKind('Work', undefined, 'home')).toBe('Work')
  })
})

describe('a backup', () => {
  it('gives back exactly what was saved', () => {
    const { backup, problems } = parseBackup(toBackupText(ENTRIES, '2026-12-18T12:00:00.000Z'))
    expect(problems).toEqual([])
    expect(backup).toEqual({ ...ENTRIES, savedAt: '2026-12-18T12:00:00.000Z' })
  })

  it('still reads a backup from when the app was called My Dashboard', () => {
    const { backup, problems } = parseBackup(JSON.stringify({ backup: 'My Dashboard', version: 1, savedAt: '2026-12-18T12:00:00Z', days: [{ day: '2026-12-10', mark: 'leave' }] }))
    expect(problems).toEqual([])
    expect(backup?.dayNotes).toEqual([{ day: '2026-12-10', mark: 'leave' }])
  })

  it('counts and names what it holds', () => {
    expect(countEntries(ENTRIES)).toBe(8)
    expect(describeEntries(ENTRIES)).toBe('2 place names, 1 area name, your home city, 1 note, 2 marked days and 1 trip name')
    expect(describeEntries({ areaNames: [], spotNames: [], dayNotes: [{ day: '2026-12-10', mark: 'sick' }], tripNames: [] })).toBe('1 marked day')
    expect(describeEntries({ ...ENTRIES, areaNames: [], dayNotes: [{ day: '2026-12-10', note: 'Rain' }], tripNames: [], home: undefined })).toBe('2 place names and 1 note')
  })

  it('refuses a damaged file, a file from elsewhere and a newer version, and says why', () => {
    const refused = ['{"backup": "My Dash', '{"name": "something else"}', backupOf({ version: 2 })].map(parseBackup)
    expect(refused.map(r => r.backup)).toEqual([undefined, undefined, undefined])
    expect(refused.map(r => r.problems[0])).toEqual([expect.stringMatching(/damaged/), expect.stringMatching(/not a backup/), expect.stringMatching(/newer version/)])
  })

  it('skips the entries it cannot read, and counts them', () => {
    const { backup, problems } = parseBackup(backupOf({
      places: [{ id: 'a', lat: 47.37, lon: 8.54, name: 'Flat', kind: 'castle' }, { id: 'b', lat: 95, lon: 8, name: 'Nowhere' }],
      days: [{ day: '18/12/2026', note: 'Wrong date' }, { day: '2026-12-10', mark: 'holiday' }, { day: '2026-12-11' }],
      trips: [{ day: '2026-11-13', name: '' }],
    }))
    // An unknown kind costs only the kind. The place keeps its name.
    expect(backup?.spotNames).toEqual([{ id: 'a', lat: 47.37, lon: 8.54, name: 'Flat' }])
    expect(backup?.dayNotes).toEqual([{ day: '2026-12-10', mark: 'holiday' }])
    expect(backup?.tripNames).toEqual([])
    expect(problems).toEqual(['4 entries could not be read and were skipped.'])
  })

  it('reads one from when days could be hidden from On this day, and leaves those alone', () => {
    const { backup, problems } = parseBackup(backupOf({ trips: [{ day: '2026-11-13', name: 'Vienna' }], hidden: [{ id: '2025-05-03', from: '2025-05-03', to: '2025-05-03' }, { id: 'b' }] }))
    expect(problems).toEqual([])
    expect(backup).toEqual({ savedAt: '2026-12-18T12:00:00Z', spotNames: [], areaNames: [], dayNotes: [], tripNames: [{ day: '2026-11-13', name: 'Vienna' }] })
  })
})
