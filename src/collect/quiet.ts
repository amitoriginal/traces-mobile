import { addDays } from '@web/data/dates'
import { distanceKm } from '@web/data/parse'
import type { DayKey, PlacePoint } from '@web/data/types'

/** The app counts 200 meters as one place. */
const SAME_PLACE_KM = 0.2

/**
 * The days without any saved place right before today, although places are on. The app itself saves one when it is opened, so without this
 * nobody would notice that the phone has stopped. A missed place can't be saved later.
 *
 * `tellsStays` is for a phone that only tells when someone comes and goes. Whoever is still where they were may simply have stayed there.
 */
export function quietDays(points: Pick<PlacePoint, 'day' | 'lat' | 'lon' | 'source'>[], today: DayKey, tellsStays: boolean): { from: DayKey; to: DayKey } | undefined {
  const saves = points.filter(p => p.source !== 'photo' && p.day <= today)
  const last = saves.findLast(p => p.day < today)
  const yesterday = addDays(today, -1)
  if (!last || last.day >= yesterday) return undefined
  if (tellsStays) {
    const now = saves.find(p => p.day === today)
    if (!now || distanceKm(last.lat, last.lon, now.lat, now.lon) <= SAME_PLACE_KM) return undefined
  }
  return { from: addDays(last.day, 1), to: yesterday }
}
