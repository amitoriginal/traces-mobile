import { addDays, DAY_MINUTES, daysBetween, minutesOf } from '../data/dates'
import type { DayKey, PlacePoint } from '../data/types'
import { formatSpan } from '../ui/format'

/** Two triggers can save the same event moments apart, and a car's radio can drop out for a moment. In minutes. */
const SAME_MOMENT = 5
/** After a longer time than this, a wake-up belongs to a night that wasn't saved. In minutes. */
const LONGEST_SLEEP = 16 * 60
/** The same for a ride: a car that was connected in the morning and disconnected in the evening made two of them. */
const LONGEST_RIDE = 6 * 60

/** The words that mean going to sleep and waking up. Any other event is shown as it was written. */
const SLEEP = /^(?:(?:go(?:ing)? to )?(?:sleep|bed)|bedtime|sleep mode(?: on)?)$/i
const WAKE = /^(?:w(?:ake|oke)[ -]?up|awake|sleep mode off)$/i
/** Something that starts and ends, such as "Car connected" and "Car disconnected", or "Airplane Mode on" and "off". */
const PAIR = /^(.+?) (connected|disconnected|on|off)$/i

/** Something that happened at one moment, in the words another shortcut handed to Save places. */
export interface Moment {
  minute: number
  until?: number
  /** How many minutes really passed until then, also when the clock changed in between. */
  lasted?: number
  title: string
  detail?: string
  at: { lat: number; lon: number }
}

interface Said {
  /** By the clock on the phone, counted from the start of the day itself. It gives something its place on the timeline. */
  minute: number
  /** The real moment, in minutes. It tells how long something took, also when the clock changed in between. */
  moment: number
  text: string
  kind: 'sleep' | 'wake' | 'start' | 'end' | 'other'
  /** What it is about, such as "car", so an end finds its start. */
  about: string
  at: Moment['at']
}

function meaningOf(text: string): Pick<Said, 'kind' | 'about'> {
  if (SLEEP.test(text)) return { kind: 'sleep', about: 'sleep' }
  if (WAKE.test(text)) return { kind: 'wake', about: 'sleep' }
  const [, about, word] = text.toLowerCase().match(PAIR) ?? []
  if (!about) return { kind: 'other', about: text.toLowerCase() }
  return { kind: word === 'connected' || word === 'on' ? 'start' : 'end', about }
}

/** What was said from the day before to the day after, in order. */
function saidAround(points: PlacePoint[], day: DayKey): Said[] {
  const [from, to] = [addDays(day, -1), addDays(day, 1)]
  const said = points.filter(p => p.event && p.day >= from && p.day <= to).map((p): Said => {
    const text = p.event!.replace(/\s+/g, ' ').trim()
    const minute = daysBetween(day, p.day) * DAY_MINUTES + minutesOf(p.time)
    const real = Date.parse(p.time) / 60_000
    return { minute, moment: Number.isFinite(real) ? real : daysBetween('1970-01-01', day) * DAY_MINUTES + minute, text, ...meaningOf(text), at: { lat: p.lat, lon: p.lon } }
  }).sort((a, b) => a.moment - b.moment)
  // The same thing said twice within moments, with nothing else said about it in between, is one event saved twice.
  return said.filter((s, i) => {
    const before = said.slice(0, i).findLast(b => b.about === s.about)
    return !(before && before.kind === s.kind && s.moment - before.moment <= SAME_MOMENT)
  })
}

/** A sleep that ended on this day. It can have begun the evening before, and then `bed` is negative. `slept` is what really passed. */
export interface Night { bed: number; up: number; slept: number }

/**
 * The events of a day, and the times asleep that fall on it. Sleep lies between "sleep" and the next "wake up", so it is
 * only known when both were saved. In `sleeps`, one that began the evening before starts at midnight.
 */
export function momentsOf(points: PlacePoint[], day: DayKey): { moments: Moment[]; sleeps: { from: number; to: number }[]; nights: Night[] } {
  const moments: Moment[] = []
  const sleeps: { from: number; to: number }[] = []
  const nights: Night[] = []
  const running = new Map<string, { shown: Moment; began: number; today: boolean; ended?: number }>()
  let asleep: Said | undefined
  for (const said of saidAround(points, day)) {
    const { minute, moment, text, kind, about, at } = said
    const today = minute >= 0 && minute < DAY_MINUTES
    const add = (title: string, detail?: string) => {
      const shown: Moment = { minute, title, at, ...(detail ? { detail } : {}) }
      if (today) moments.push(shown)
      return shown
    }
    if (kind === 'sleep') {
      asleep = said
      add('Went to sleep')
    } else if (kind === 'wake') {
      const slept = asleep && moment - asleep.moment <= LONGEST_SLEEP ? moment - asleep.moment : undefined
      if (asleep && slept !== undefined) {
        sleeps.push({ from: asleep.minute, to: minute })
        if (today) nights.push({ bed: asleep.minute, up: minute, slept })
      }
      asleep = undefined
      add('Woke up', slept !== undefined ? `${formatSpan(slept)} after going to sleep` : undefined)
    } else if (kind === 'start') {
      const last = running.get(about)
      // Back within moments means that it never really ended.
      if (last?.ended !== undefined && moment - last.ended <= SAME_MOMENT) {
        last.ended = undefined
        delete last.shown.until
        delete last.shown.lasted
      } else running.set(about, { shown: add(text), began: moment, today })
    } else if (kind === 'end') {
      // An end belongs to its start on the same day, and for a ride also after midnight. After too long a time, the end of
      // one and the start of another were missed in between, so both stand on their own. "Airplane Mode on" can really
      // last that long.
      const start = running.get(about)
      const isRide = /disconnected$/i.test(text)
      if ((today || isRide) && start?.today && start.ended === undefined && moment - start.began <= (isRide ? LONGEST_RIDE : Infinity)) {
        start.ended = moment
        start.shown.until = minute
        start.shown.lasted = Math.round(moment - start.began)
      } else add(text)
    } else add(text)
  }
  return {
    moments: moments.map(m => ({ ...m, title: m.title.charAt(0).toUpperCase() + m.title.slice(1) })),
    sleeps: sleeps.map(s => ({ from: Math.max(0, s.from), to: Math.min(DAY_MINUTES, s.to) })).filter(s => s.to > s.from),
    nights,
  }
}
