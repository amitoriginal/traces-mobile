import { addDays, daysOfMonth } from '@web/data/dates'
import type { DayKey, DayRecord } from '@web/data/types'
import type { StepsOfDay } from '../../modules/traces-collector'

/** A watch hands its steps to the phone late, so the last days are read again each time. */
const AGAIN = 7

/** Days as Health gives them, in the form of the app. Health leaves out days without any stairs, and they count as zero, as in a file. */
export function recordsOf(days: StepsOfDay[], today: DayKey): DayRecord[] {
  const hasFloors = days.some(d => d.floors !== undefined)
  return days.flatMap(({ date, steps, metres, floors }): DayRecord[] => {
    if (date > today || (steps === undefined && metres === undefined && floors === undefined)) return []
    const climbed = floors ?? (hasFloors && steps !== undefined ? 0 : undefined)
    return [{
      date,
      ...(steps !== undefined ? { steps: Math.round(steps) } : {}),
      ...(metres !== undefined ? { distanceKm: Math.round(metres) / 1000 } : {}),
      ...(climbed !== undefined ? { floors: Math.round(climbed) } : {}),
      ...(date === today ? { inProgress: true as const } : {}),
    }]
  })
}

/** From which day on steps have to be read, or nothing when all of them have. */
export function stepsFrom(days: DayRecord[], today: DayKey): DayKey | undefined {
  const newest = days.findLast(d => d.steps !== undefined && d.date <= today)?.date
  return newest && addDays(newest, -AGAIN)
}

/**
 * A moment as the clock of this phone shows it, such as 2026-12-16T21:00:00-05:00. In UTC it would be the next day by then, and today's steps
 * would count as those of a whole day.
 */
export function byClock(moment: Date): string {
  const offset = -moment.getTimezoneOffset()
  const two = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, '0')
  return `${new Date(moment.getTime() + offset * 60_000).toISOString().slice(0, 19)}${offset < 0 ? '-' : '+'}${two(offset / 60)}:${two(offset % 60)}`
}

/** A year of steps as a file, the way web/docs/files.md describes it. */
export function yearText(year: string, days: DayRecord[], savedAt: string): string {
  const inYear = days.filter(d => d.date.startsWith(year))
  const block = (name: string, field: 'steps' | 'distanceKm' | 'floors') => {
    const known = inYear.filter(d => d[field] !== undefined)
    return known.length ? [name, ...known.map(d => d.date), ...known.map(d => String(d[field]))] : []
  }
  return [`saved ${savedAt}`, ...block('steps', 'steps'), ...block('distance km', 'distanceKm'), ...block('floors', 'floors')].join('\n') + '\n'
}

/** The oldest day that is asked for at first. No phone counted steps before. */
export const FIRST_STEPS: DayKey = daysOfMonth('2014-09')[0]!
