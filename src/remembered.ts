import { useSyncExternalStore } from 'react'
import { openStorage } from './storage/open'

/**
 * What someone chose to look at, such as a period. It holds no loaded data, and with none of it the app simply starts from the
 * beginning.
 */
interface Remembered {
  /** The welcome of a first visit was closed. */
  welcomed: boolean
  /** The period of Trends. Empty until one is chosen, and then the data decides. */
  trends: '' | '30' | '90' | '365' | 'all'
  part: 'overview' | 'cities' | 'movement' | 'screen'
}
const FIRST: Remembered = { welcomed: false, trends: '', part: 'overview' }
const ALLOWED: { [K in keyof Remembered]: readonly Remembered[K][] } = {
  welcomed: [true, false], trends: ['', '30', '90', '365', 'all'], part: ['overview', 'cities', 'movement', 'screen'],
}

/** Apart from the data, because it is read at once, while the first screen is drawn. */
let storage: ReturnType<typeof openStorage> | undefined
const opened = () => {
  if (!storage) {
    storage = openStorage('remembered')
    storage.execSync('CREATE TABLE IF NOT EXISTS remembered (name TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL) WITHOUT ROWID')
  }
  return storage
}

const listeners = new Set<() => void>()
const cache: Partial<Remembered> = {}

function recall<K extends keyof Remembered>(name: K): Remembered[K] {
  const known = cache[name]
  if (known !== undefined) return known
  let value = FIRST[name]
  try {
    const saved: unknown = JSON.parse(opened().getFirstSync<{ value: string }>('SELECT value FROM remembered WHERE name = ?', name)?.value ?? 'null')
    // It can be from an older version, so it is checked before it is used.
    value = ALLOWED[name].find(v => v === saved) ?? value
  } catch (error) {
    console.warn('What was looked at last is not known', error)
  }
  cache[name] = value
  return value
}

function remember<K extends keyof Remembered>(name: K, next: Remembered[K]) {
  cache[name] = next
  try {
    opened().runSync('INSERT INTO remembered (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value', name, JSON.stringify(next))
  } catch (error) {
    console.warn('What is looked at could not be remembered', error)
  }
  listeners.forEach(notify => notify())
}

/** Trends begins with its first part again. If another one can't be drawn, it would otherwise fail with every start. */
export const forgetPart = () => { if (recall('part') !== FIRST.part) remember('part', FIRST.part) }

export function useRemembered<K extends keyof Remembered>(name: K): [Remembered[K], (value: Remembered[K]) => void] {
  const value = useSyncExternalStore(notify => { listeners.add(notify); return () => { listeners.delete(notify) } }, () => recall(name))
  return [value, next => remember(name, next)]
}
