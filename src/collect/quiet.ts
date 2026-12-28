import { addDays } from '@web/data/dates'
import { distanceKm } from '@web/data/parse'
import type { DayKey, PlacePoint } from '@web/data/types'

/** The app counts 200 meters as one place. */
const SAME_PLACE_KM = 0.2
/** An iPhone reports only some time after someone left where they were until then, in milliseconds. */
const REPORTED_BY_THEN = 3 * 60 * 60_000

/**
 * The days without any saved place right before today, although places are on. The app itself saves one when it is opened, so without this
 * nobody would notice that the phone has stopped. A missed place can't be saved later.
 *
 * `since` is the day on which places were turned on. What is missing before that was never meant to be there, as after loading an old folder.
 * `tellsStays` is for a phone that only tells when someone comes and goes. Whoever is still where they were may simply have stayed there.
 * While the first save of today is too new to say anything, the last day with one counts instead. Someone may only ever look in briefly.
 */
export function quietDays(points: Pick<PlacePoint, 'day' | 'time' | 'lat' | 'lon' | 'source'>[], today: DayKey, since: DayKey | undefined, tellsStays: boolean, now = Date.now()): { from: DayKey; to: DayKey } | undefined {
  if (!since) return undefined
  const saves = points.filter(p => p.source !== 'photo' && p.day <= today)
  const last = saves.findLast(p => p.day < today)
  // The day of the switch itself can have been over already.
  const from = addDays(last && last.day > since ? last.day : since, 1)
  const to = addDays(today, -1)
  if (from > to) return undefined
  if (tellsStays) {
    const first = saves.find(p => p.day === today)
    if (!first || now - Date.parse(first.time) < REPORTED_BY_THEN) {
      const isFirstOfAll = !last || !saves.some(p => p.day < last.day)
      return isFirstOfAll ? undefined : quietDays(saves.filter(p => p.day <= last.day), last.day, since, tellsStays, now)
    }
    if (last && distanceKm(last.lat, last.lon, first.lat, first.lon) <= SAME_PLACE_KM) return undefined
  }
  return { from, to }
}
