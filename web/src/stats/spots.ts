import { distanceKm } from '../data/parse'
import type { AreaName, PlaceKind, PlacePoint } from '../data/types'

/** Saves this close together count as one place, such as a home or an office. */
export const SPOT_KM = 0.2
/** Saves can be off by 100 meters or more, so one home can look like two. The same name joins them again. */
const SAME_NAME_KM = 0.5

const KM_PER_DEGREE = 111.32

export interface Spot {
  id: string
  lat: number
  lon: number
  name: string
  named: boolean
  /** What the place is to the person, if they said so when naming it. */
  kind?: PlaceKind
}

/** Looks up what is near a position without comparing it to everything, because a photo library can hold thousands. */
class NearbyIndex<T extends { lat: number; lon: number }> {
  private cells = new Map<string, T[]>()

  private column(lon: number, row: number) {
    const width = SPOT_KM / (KM_PER_DEGREE * Math.max(0.01, Math.cos((row * SPOT_KM) / KM_PER_DEGREE * (Math.PI / 180))))
    return Math.floor(lon / width)
  }

  private row(lat: number) {
    return Math.floor((lat * KM_PER_DEGREE) / SPOT_KM)
  }

  add(item: T) {
    const row = this.row(item.lat)
    const key = `${row},${this.column(item.lon, row)}`
    this.cells.set(key, [...(this.cells.get(key) ?? []), item])
  }

  nearest(lat: number, lon: number): T | undefined {
    let best: T | undefined
    let bestKm = SPOT_KM
    const middle = this.row(lat)
    for (let row = middle - 1; row <= middle + 1; row++) {
      const column = this.column(lon, row)
      for (let c = column - 1; c <= column + 1; c++) {
        for (const item of this.cells.get(`${row},${c}`) ?? []) {
          const km = distanceKm(lat, lon, item.lat, item.lon)
          if (km <= bestKm) [best, bestKm] = [item, km]
        }
      }
    }
    return best
  }
}

/**
 * Groups saves into single places. Each save is compared with places found so far, oldest first. A place whose saves came
 * without a city is called by where it lies, if `nearOf` knows that.
 */
export function findSpots(points: PlacePoint[], names: AreaName[], nearOf?: (spot: Spot, firstSave: string) => string | undefined) {
  type Found = Spot & { cities: Map<string, number>; first: string }
  const index = new NearbyIndex<Found>()
  const spots: Found[] = []
  const spotOf = new Map<string, string>()
  for (const p of points) {
    let spot = index.nearest(p.lat, p.lon)
    if (!spot) {
      spot = { id: `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`, lat: p.lat, lon: p.lon, name: '', named: false, cities: new Map(), first: p.key }
      spots.push(spot)
      index.add(spot)
    }
    if (p.city) spot.cities.set(p.city, (spot.cities.get(p.city) ?? 0) + 1)
    spotOf.set(p.key, spot.id)
  }

  const given = new NearbyIndex<AreaName>()
  names.forEach(n => given.add(n))
  const finished = new Map<string, Spot>()
  const joined = new Map<string, string>()
  for (const { cities, first, ...spot } of spots) {
    const own = given.nearest(spot.lat, spot.lon)
    const name = own?.name
    const twin = name && [...finished.values()].find(f => f.named && f.name === name && distanceKm(f.lat, f.lon, spot.lat, spot.lon) <= SAME_NAME_KM)
    if (twin) {
      joined.set(spot.id, twin.id)
      continue
    }
    const city = [...cities].sort((a, b) => b[1] - a[1])[0]?.[0]
    const near = name ? undefined : city ? `in ${city}` : nearOf?.(spot, first)
    finished.set(spot.id, { ...spot, name: name ?? (near ? `Place ${near}` : 'Unnamed place'), named: Boolean(name), ...(own?.kind ? { kind: own.kind } : {}) })
  }
  if (joined.size) spotOf.forEach((id, key) => joined.has(id) && spotOf.set(key, joined.get(id)!))
  return { spots: finished, spotOf }
}
