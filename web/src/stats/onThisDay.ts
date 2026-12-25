import { addDays, isIsoDate } from '../data/dates'
import type { DayKey } from '../data/types'
import type { DiaryDay } from './diary'

/** So many days before and after the date still count as that week. */
const AROUND = 3

/** What an earlier year has to tell about a date. */
export interface Memory {
  /** Its year can be one earlier than the date asked for, because the week around New Year lies in two. */
  line: DiaryDay
  /** False when the date itself had nothing to tell, and this is another day of that week. */
  exact: boolean
  /** An ordinary day, such as one that only steps are known of. */
  plain: boolean
}

/** The same date in another year. 29 February becomes the 28th where there is none. */
export function sameDateIn(year: number, day: DayKey): DayKey {
  // Four digits, because a camera with a wrong clock can date a photo to the year 1.
  const four = String(year).padStart(4, '0')
  const date = `${four}${day.slice(4)}`
  return isIsoDate(date) ? date : `${four}-02-28`
}

/**
 * Whether there is more to a day than steps and the places of every week. A place that is new, or that someone came back
 * to, has a star. Nobody needs to be reminded of being sick, so then only their own words count, and not the long night.
 */
const tells = (d: DiaryDay) => Boolean(d.note || (d.mark !== 'sick' && (d.mark || d.trip || d.photos || d.specials.length)))

/** 18 photos and 20 are about as many. Only around twice as many say more. */
const about = (count: number) => Math.round(Math.log2(count + 1))

/** What says most comes first: own words, then what was special, a trip, and the number of photos. */
const more = (a: DiaryDay, b: DiaryDay) =>
  Number(Boolean(b.note)) - Number(Boolean(a.note))
  || Math.min(b.specials[0]?.days ?? 0, 1e6) - Math.min(a.specials[0]?.days ?? 0, 1e6)
  || Number(Boolean(b.trip)) - Number(Boolean(a.trip))
  || about(b.photos) - about(a.photos)

/**
 * What happened on a date in every earlier year, the last one first. When the date itself has nothing to tell, the day of
 * that week that has most is taken, and an ordinary day only when the whole week is one.
 */
export function onThisDay(diary: DiaryDay[], date: DayKey): Memory[] {
  const byDay = new Map(diary.map(d => [d.day, d]))
  const first = Number(diary.at(-1)?.day.slice(0, 4) ?? Infinity)
  const memories: Memory[] = []
  for (let year = Number(date.slice(0, 4)) - 1; year >= first; year--) {
    const same = sameDateIn(year, date)
    // Below 29 February stands the 28th of another year, and then the card has to say so.
    const exact = same.slice(4) === date.slice(4)
    const line = byDay.get(same)
    if (line && tells(line)) {
      memories.push({ line, exact, plain: false })
      continue
    }
    // The nearest days come first, so of two with as much to tell the nearer one wins.
    const week = Array.from({ length: AROUND * 2 }, (_, i) => byDay.get(addDays(same, (i % 2 ? 1 : -1) * (Math.floor(i / 2) + 1)))).filter(d => d !== undefined && tells(d))
    const best = week.sort((a, b) => more(a!, b!))[0]
    if (best) memories.push({ line: best, exact: false, plain: false })
    else if (line) memories.push({ line, exact, plain: true })
  }
  return memories
}
