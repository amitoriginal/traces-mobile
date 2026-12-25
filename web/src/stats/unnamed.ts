import { distanceKm } from '../data/parse'
import type { DayKey } from '../data/types'
import type { Model } from '../model'
import { SPOT_KM, type Spot } from './spots'

/** A single place without a name, the days someone was there, and how many photos they took. */
export interface Unnamed {
  spot: Spot
  /** One of its saves. A place can join another one with the same name, and is found again by it. */
  save: string
  days: DayKey[]
  photos: number
}

/**
 * The places that have no name yet: the ones with the most days first, and of those with as many the latest. Points of a
 * track are the way and no place. `skipped` are the positions of places that someone chose not to name.
 */
export function unnamedPlaces({ data, spots, spotOf, lastPlaceDay }: Pick<Model, 'data' | 'spots' | 'spotOf' | 'lastPlaceDay'>, skipped: { lat: number; lon: number }[]): Unnamed[] {
  const found = new Map<string, { save: string; days: Set<DayKey>; photos: number }>()
  for (const p of data.points) {
    const id = spotOf.get(p.key)!
    if (p.source === 'track' || p.day > lastPlaceDay || spots.get(id)!.named) continue
    if (!found.has(id)) found.set(id, { save: p.key, days: new Set(), photos: 0 })
    const place = found.get(id)!
    place.days.add(p.day)
    if (p.source === 'photo') place.photos++
  }
  return [...found].map(([id, { save, days, photos }]) => ({ spot: spots.get(id)!, save, days: [...days].sort(), photos }))
    .filter(({ spot }) => !skipped.some(s => distanceKm(s.lat, s.lon, spot.lat, spot.lon) <= SPOT_KM))
    .sort((a, b) => b.days.length - a.days.length || b.days.at(-1)!.localeCompare(a.days.at(-1)!))
}
