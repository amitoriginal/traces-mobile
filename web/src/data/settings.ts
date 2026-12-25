import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'

/**
 * `streets`: load the online street map. `flat`: look straight down instead of in 3D.
 * `solid`: plain bars and buttons instead of glass.
 */
export type Setting = 'streets' | 'flat' | 'solid'

/** What a setting is until the person changes it. The owner chose streets from the start, on 21 December 2026. */
const DEFAULTS: Record<Setting, boolean> = { streets: true, flat: false, solid: false }

export async function readSetting(name: Setting) {
  try {
    const value = (await db.meta.get(name))?.value
    return value === undefined ? DEFAULTS[name] : value === 'on'
  } catch {
    // Nobody can tell what was chosen. Whoever switched streets off must not have them back because of that.
    return name !== 'streets' && DEFAULTS[name]
  }
}

/** Undefined until it is known, so nothing is requested from the map service before the choice has been read. */
export const useSetting = (name: Setting): boolean | undefined => useLiveQuery(() => readSetting(name), [name])

export const setSetting = (name: Setting, on: boolean) => db.meta.put({ key: name, value: on ? 'on' : 'off' })
