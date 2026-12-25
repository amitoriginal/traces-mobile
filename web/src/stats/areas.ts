import { distanceKm } from '../data/parse'
import type { NameNear } from '../data/cityNames'
import type { AreaName, DayKey, PlacePoint } from '../data/types'
import { listed } from '../ui/format'

/** Points this close to a busy spot count as the same area, roughly a city with its suburbs. */
export const AREA_KM = 30
const CELL_DEG = 0.1

export interface Area {
  id: string
  lat: number
  lon: number
  name: string
  named: boolean
  /**
   * Without a name of its own: where it lies, such as "near Graz", if there is a city around, and which city that is. Two
   * areas can both be near a large one. Then `near` is the same for them, and `name` tells them apart.
   */
  near?: string
  city?: string
  /** Whether the person chose this name, instead of it coming from a file. */
  ownName: boolean
  days: number
}

const coordinates = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(1)}°${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(1)}°${lon < 0 ? 'W' : 'E'}`

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
/** An area anywhere but at the start of a line, such as "Mostly Vienna" or "Mostly near Graz". */
export const inLine = (area: Area) => (area.named ? area.name : area.name.replace(/^Near /, 'near '))

/** The same in as few words as possible: two areas near one city read alike. */
export const shortName = (area: Area) => area.near ?? inLine(area)

/** Several areas in one line, such as "Vienna, near Graz and near Linz". Two areas near the same city are named once. */
export const areaList = (areas: Area[], most?: number) => listed([...new Set(areas.map(shortName))].map((name, i) => (i || areas[0]?.named ? name : capital(name))), most)

/** An area as part of a sentence, such as "in Vienna", or "in the area near Graz". */
export const inSentence = (area: Area) => (area.named ? area.name : `the area ${inLine(area)}`)

/** Groups places into areas, starting from the spot with the most points. */
export function findAreas(points: PlacePoint[], names: AreaName[], nameNear?: NameNear) {
  const cells = new Map<string, { lat: number; lon: number; count: number }>()
  for (const p of points) {
    const key = `${Math.round(p.lat / CELL_DEG)},${Math.round(p.lon / CELL_DEG)}`
    const c = cells.get(key) ?? { lat: 0, lon: 0, count: 0 }
    cells.set(key, { lat: c.lat + p.lat, lon: c.lon + p.lon, count: c.count + 1 })
  }
  const centres: { lat: number; lon: number }[] = []
  for (const c of [...cells.values()].sort((a, b) => b.count - a.count)) {
    const lat = c.lat / c.count
    const lon = c.lon / c.count
    if (!centres.some(a => distanceKm(a.lat, a.lon, lat, lon) <= AREA_KM)) centres.push({ lat, lon })
  }

  const closest = new Map<string, number>()
  const savedIn = new Map<DayKey, Set<number>>()
  for (const p of points) {
    let best = 0
    let bestKm = Infinity
    centres.forEach((a, i) => {
      const km = distanceKm(a.lat, a.lon, p.lat, p.lon)
      if (km < bestKm) [best, bestKm] = [i, km]
    })
    closest.set(p.key, best)
    if (p.source !== 'photo') savedIn.set(p.day, (savedIn.get(p.day) ?? new Set()).add(best))
  }

  const groups = centres.map(() => ({ days: new Map<DayKey, number>(), cities: new Map<string, number>() }))
  for (const p of points) {
    const g = groups[closest.get(p.key)!]!
    // A photo can come from someone else's phone, so on a day with saves it only counts where one of them was made too.
    if (savedIn.get(p.day)?.has(closest.get(p.key)!) ?? true) g.days.set(p.day, (g.days.get(p.day) ?? 0) + 1)
    if (p.city) g.cities.set(p.city, (g.cities.get(p.city) ?? 0) + 1)
  }

  // Each day belongs to the area where most of its points are.
  const busiest = new Map<DayKey, { area: number; count: number }>()
  groups.forEach((g, area) => g.days.forEach((count, day) => {
    if (count > (busiest.get(day)?.count ?? 0)) busiest.set(day, { area, count })
  }))

  // The areas with the most points come first, so of two near the same city that one is called by it.
  const taken = new Set<string>()
  const areas = centres.map((c, i): Area => {
    const given = names
      .map(n => ({ name: n.name, km: distanceKm(n.lat, n.lon, c.lat, c.lon) }))
      .filter(n => n.km <= AREA_KM)
      .sort((a, b) => a.km - b.km)[0]?.name
    const city = [...groups[i]!.cities].sort((a, b) => b[1] - a[1])[0]?.[0]
    const near = given ?? city ? undefined : nameNear?.(c.lat, c.lon)
    const own = near && nameNear!(c.lat, c.lon, taken)!.text
    if (own) taken.add(own)
    return {
      id: `${c.lat.toFixed(1)},${c.lon.toFixed(1)}`,
      lat: c.lat,
      lon: c.lon,
      name: given ?? city ?? capital(own ?? `near ${coordinates(c.lat, c.lon)}`),
      named: Boolean(given ?? city),
      ...(near ? { near: near.text, city: near.city } : {}),
      ownName: Boolean(given),
      days: groups[i]!.days.size,
    }
  })
  const areaOfDay = new Map([...busiest].map(([day, b]) => [day, areas[b.area]!.id]))
  const areaOfSave = new Map([...closest].map(([key, i]) => [key, areas[i]!.id]))
  return { areas: [...areas].sort((a, b) => b.days - a.days), areaOfDay, areaOfSave }
}

/** How many days were spent mostly in each area. */
export function daysPerArea(areaOfDay: Map<DayKey, string>, from: DayKey, to: DayKey) {
  const days = new Map<string, number>()
  areaOfDay.forEach((area, day) => {
    if (day >= from && day <= to) days.set(area, (days.get(area) ?? 0) + 1)
  })
  return days
}
