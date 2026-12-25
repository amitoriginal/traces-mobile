import type { Model } from '@web/model'
import { period, type Range } from '@web/stats/daily'

/** The first day that anything is known about, as the web app's model counts it. */
const firstDayOf = ({ data, screen, lastDay }: Model) => [data.days[0]?.date, data.points[0]?.day, screen[0]?.date].filter(day => day !== undefined).sort()[0] ?? lastDay

/**
 * The same model for another period. A map is about where someone has ever been, and Trends about how things are now, so each
 * tab has a period of its own, and nothing has to be worked out again for it.
 */
export function inPeriod(model: Model, range: Range): Model {
  // A year that was chosen before other files were loaded can be gone, and then there is all time to look at.
  const isGone = typeof range === 'string' && range !== 'all' && !model.daysWithData.some(day => day.startsWith(range))
  const chosen = isGone ? 'all' : range
  return { ...model, range: chosen, period: period(chosen, model.lastDay, firstDayOf(model)) }
}
