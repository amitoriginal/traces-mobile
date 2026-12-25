import { dayFormat, formatClock, toDayKey } from '../data/dates'
import type { DayKey } from '../data/types'

/** Texts in one line, such as "Home, Work and Gym". Of a long list only the first ones are named. */
export function listed(texts: string[], most = Infinity) {
  const shown = texts.length > most ? [...texts.slice(0, most), `${texts.length - most} more`] : texts
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}` : shown.join('')
}

export const formatCount = (n: number) => Math.round(n).toLocaleString()

/** Such as "6.3", or "6,3" where the phone's region writes it so. */
export const formatDecimal = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Such as "4.2 km", or "4,2 km" where the phone writes it that way. A long distance needs no decimals. */
export const formatKm = (km: number) => `${km < 100 ? formatDecimal(km) : formatCount(km)}\u00a0km`

/** Next to an average: for how many days of a period something is known, when that is well below all of them. */
export const knownFor = (known: number, days: number) => (known && known < days * 0.7 ? `Known for ${formatCount(known)} of ${formatCount(days)} days` : undefined)

/** A number with what it counts, such as "1 day" or "12 days". */
export const counted = (n: number, one: string, many = `${one}s`) => `${formatCount(n)} ${n === 1 ? one : many}`

/** Such as "36m" or "8h 59m", which never breaks in the middle. */
export function formatDuration(seconds: number) {
  const minutes = Math.round(seconds / 60)
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h\u00a0${String(minutes % 60).padStart(2, '0')}m`
}

/** A longer time, in minutes: "45m", "3h 10m" or "4d 18h". */
export function formatSpan(minutes: number) {
  const hours = Math.round(minutes / 60)
  return hours < 24 ? formatDuration(minutes * 60) : `${Math.floor(hours / 24)}d\u00a0${hours % 24}h`
}

/**
 * From one minute to another, such as "7:02 AM to 8:00 AM", or a single time when both are the same. On a trip `dayOf`
 * names the days, and a day that both share only once.
 */
export function formatTimes(from: number, to: number, dayOf?: (minute: number) => string) {
  const [first, last] = [from, to].map(minute => (dayOf ? ` on ${dayOf(minute)}` : ''))
  return from === to ? `${formatClock(from)}${first}` : `${formatClock(from)}${first === last ? '' : first} to ${formatClock(to)}${last}`
}

export const formatPercent = (share: number) => `${Math.abs(Math.round(share * 100))}%`

/** Axis labels for steps: 0, 5K, 10K. */
export const formatThousands = (value: number) => (value === 0 ? '0' : `${value / 1000}K`)

/**
 * The time of a build as one number, year.month.day.hours-minutes, such as 2026.12.22.1012. It is in the phone's own
 * time, so it reads like the clock, and the code names no time zone.
 */
export function formatVersion(at: string) {
  const built = new Date(at)
  const clock = [built.getHours(), built.getMinutes()].map(n => String(n).padStart(2, '0')).join('')
  return `${toDayKey(built).replaceAll('-', '.')}.${clock}`
}

/** A moment as the phone shows it, such as 18 December, 8:15 pm. */
export const formatMoment = (at: string) => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })

/** The days of a trip in the phone's own way, such as "14 – 17 Nov". The year is added where nothing else says it. */
export function formatTripDays({ from, to }: { from: DayKey; to: DayKey }, withYear = false) {
  const hasYear = withYear || from.slice(0, 4) !== to.slice(0, 4)
  const style = dayFormat({ day: 'numeric', month: 'short', ...(hasYear ? { year: 'numeric' } : {}) })
  return style.formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`))
}
