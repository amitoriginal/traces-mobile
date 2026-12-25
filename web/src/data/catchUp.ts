import { addDays, toDayKey } from './dates'
import type { Dataset, DayKey, DayRecord, FileNote } from './types'

/** The iPhone keeps about four weeks of screen time. Older days can't be saved any more. */
const SCREEN_DAYS_KEPT = 27
/** Save photo places saves the photos of the last 14 days every Sunday. */
export const PHOTO_DAYS = 14
/** Save steps saves the last 60 days. A run ignores its first day in case it is only partly there, so it fills 59. */
const STEPS_DAYS = 60

export interface CatchUp {
  /**
   * Steps are saved by hand. The newest day that has all of them, if any. With no steps yet, or a gap longer than Save steps
   * reaches back, the years that Save steps year has to save, oldest first.
   */
  steps?: { ends?: DayKey; years?: number[] }
  /** Screen time saves itself at 11:00. The first missing day that the iPhone still keeps. */
  screen?: DayKey
  /** Places save themselves several times a day, and can't be saved later. The last day with one, once they stopped. */
  places?: DayKey
  /** Photo places save themselves every Sunday. The day of the last run, once a Sunday was missed. */
  photos?: DayKey
}

/** Every year from the one of the first day to the one of the second, such as [2026, 2027]. */
const yearsBetween = (from: DayKey, to: DayKey) => {
  const years: number[] = []
  for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) years.push(year)
  return years
}

/** The last day that is over in the files. Save steps runs in the middle of a day, so that one has only a part of its steps. */
const complete = ({ date, inProgress }: DayRecord) => (inProgress ? addDays(date, -1) : date)

/**
 * What the shortcuts could still add, so the Data tab can say so.
 *
 * Steps are behind once yesterday is missing. Save steps fills the last 60 days. With no steps yet, or a longer gap, Save
 * steps year has to run for each year of the gap, oldest first, which saves the whole year up to now. Only the newest
 * saved day is known here, so running a newer year first would hide an older gap. Health keeps every step, so a late
 * run loses nothing.
 *
 * Screen time and places save themselves, and their files can lie in the folder long before anyone loads it. So a day of
 * them only counts as missing when it already was at the last load. Screen time for a day is saved the next morning at
 * 11:00, so a load can lack the day before. A photo is no saved place, or it would hide that Save places has stopped.
 * Whether photo places are still saved can only be told from the names of their files, because nobody takes photos every day.
 */
export function catchUp(data: Pick<Dataset, 'days' | 'screen' | 'points'>, today: DayKey, { loadedAt, files }: { loadedAt?: string; files: Pick<FileNote, 'name'>[] }): CatchUp {
  const result: CatchUp = {}
  // The days come oldest first. One after today was saved while the clock was wrong.
  const last = data.days.findLast(d => d.steps !== undefined && d.date <= today)
  // The first day Save steps fills completely, with one day to spare.
  const reach = addDays(today, -(STEPS_DAYS - 2))
  // A first run brings this year, and last year too while the last two months reach into it.
  if (!last) result.steps = { ends: undefined, years: yearsBetween(reach, today) }
  else if (last.date < reach) {
    // A longer gap needs Save steps year. It starts at the newest day itself while that one is unfinished, so an
    // unfinished 31 December is saved again with its year.
    result.steps = { ends: complete(last), years: yearsBetween(last.inProgress ? last.date : addDays(last.date, 1), today) }
  } else if (last.date < addDays(today, -1)) result.steps = { ends: complete(last) }

  const loaded = loadedAt ? toDayKey(new Date(loadedAt)) : today
  const screenDays = new Set(data.screen.map(r => r.date))
  const firstScreen = data.screen[0]?.date
  if (firstScreen) {
    const stillKept = Array.from({ length: SCREEN_DAYS_KEPT }, (_, i) => addDays(today, i - SCREEN_DAYS_KEPT))
    const missing = stillKept.filter(day => day > firstScreen && day <= addDays(loaded, -2) && !screenDays.has(day))
    // A day that has a file with nothing in it may never have more, as when the phone was off. It must not hide another one.
    const tried = new Set(files.map(f => f.name.match(/^screentime-(\d{4}-\d{2}-\d{2})/i)?.[1]))
    result.screen = missing.find(day => !tried.has(day)) ?? missing[0]
  }
  const lastPlace = data.points.findLast(p => p.source !== 'photo' && p.day <= today)?.day
  if (lastPlace && lastPlace < addDays(loaded, -1)) result.places = lastPlace
  const lastPhotos = files.flatMap(f => f.name.match(/^photos-(\d{4}-\d{2}-\d{2})\.txt$/i)?.[1] ?? []).sort().at(-1)
  if (lastPhotos && lastPhotos < addDays(loaded, -7)) result.photos = lastPhotos
  return result
}
