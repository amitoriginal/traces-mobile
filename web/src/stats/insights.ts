import { addDays, formatDay, isWeekend } from '../data/dates'
import { counted } from '../ui/format'
import { inSentence, type Area } from './areas'
import { weekendCity } from './cities'
import { compare, mean, median, weekendSplit, within, type Comparison, type DayValue } from './daily'

export interface Insight {
  id: string
  title: string
  detail: string
  verdict: Comparison['verdict']
}

const count = (value: number) => Math.round(value).toLocaleString()
const tens = (value: number) => Math.abs(Math.round(value / 10) * 10)

interface Wording {
  more: string
  fewer: string
  unclear: string
  /** What is compared, while there are too few days for an answer. */
  topic: string
  /** What an answer takes: how many days, and from how many separate stays, trips or weeks. */
  needs: string
  basedOn: string
  note?: string
  /** Days the person marked as holiday, leave or sick, which this comparison left out. */
  leftOut?: number
}

function describe(id: string, c: Comparison | undefined, text: Wording): Insight | undefined {
  if (!c) return undefined
  const { verdict } = c
  const out = text.leftOut ? ` ${text.leftOut === 1 ? 'One marked day is' : `${text.leftOut} marked days are`} left out.` : ''
  if (verdict === 'too few days') {
    return { id, verdict, title: text.topic, detail: `Not enough days yet: ${text.basedOn}. This needs at least ${text.needs}.${out}` }
  }
  if (verdict === 'unclear') {
    return { id, verdict, title: text.unclear, detail: `If there is one, it is too small so far to tell apart from normal ups and downs. Based on ${text.basedOn}.${out}` }
  }
  const [small, large] = [tens(c.low), tens(c.high)].sort((a, b) => a - b) as [number, number]
  return {
    id, verdict,
    title: c.difference > 0 ? text.more : text.fewer,
    detail: `Likely between ${count(small)} and ${count(large)}. Based on ${text.basedOn}.${text.note ? ` ${text.note}` : ''}${out}`,
  }
}

interface InsightInput {
  steps: DayValue[]
  screen: DayValue[]
  lastDay: string
  home?: Area
  /** The other city of everyday life, if there is one. */
  second?: Area
  areaOfDay: Map<string, string>
  /** Days marked as holiday, leave or sick. They are no usual days, so comparisons leave them out. */
  marked: Set<string>
}

/** A week is compared with so many before it. */
const WEEKS_BEFORE = 8

function thisWeek({ steps, lastDay, marked }: InsightInput): Insight | undefined {
  // A week in bed is no lazy one, and a holiday no active one.
  const usualDays = steps.filter(d => !marked.has(d.date))
  const weekAverage = (weeksAgo: number) => {
    const to = addDays(lastDay, -7 * weeksAgo)
    const days = within(usualDays, { from: addDays(to, -6), to, days: 7 })
    return days.length >= 5 ? mean(days.map(d => d.value)) : undefined
  }
  const now = weekAverage(0)
  const earlier = Array.from({ length: WEEKS_BEFORE }, (_, i) => weekAverage(i + 1)).filter(v => v !== undefined)
  const usual = median(earlier)
  if (now === undefined || earlier.length < 4 || !usual) return undefined
  const areAllKnown = earlier.length === WEEKS_BEFORE
  const average = `${count(now)} steps a day in the week up to ${formatDay(lastDay, { day: 'numeric', month: 'short' })}`
  const percent = Math.round((now / usual - 1) * 100)
  const [least, most] = [Math.min(...earlier), Math.max(...earlier)]
  const unusual = now > most ? 'most active' : now < least ? 'least active' : undefined
  return {
    id: 'week',
    verdict: unusual ? 'clear' : 'unclear',
    title: unusual ? `Your ${unusual} week of the ${areAllKnown ? `last ${earlier.length + 1}` : `${earlier.length + 1} that are known`}` : 'A week like many others',
    // Next to "like many others", a percentage would sound like the opposite.
    detail: unusual
      ? `${average}, ${percent ? `${Math.abs(percent)}%` : 'less than 1%'} ${now > usual ? 'above' : 'below'} your usual ${count(usual)}.`
      : `${average}. The ${earlier.length} weeks ${areAllKnown ? 'before' : 'known before that'} had between ${count(least)} and ${count(most)}.`,
  }
}

/** A short, fixed list of questions. Checking everything against everything would mostly find coincidences. */
export function findInsights(input: InsightInput): Insight[] {
  const { steps, screen, lastDay, home, second, areaOfDay, marked } = input
  const everyDay = within(steps, { from: addDays(lastDay, -364), to: lastDay, days: 365 })
  const usual = (rows: DayValue[]) => rows.filter(d => !marked.has(d.date))
  const markedIn = (rows: DayValue[]) => rows.length - usual(rows).length
  const year = usual(everyDay)
  const found = [thisWeek(input)]

  const daysIn = (area: Area, rows = year) => rows.filter(d => areaOfDay.get(d.date) === area.id)
  const lately = new Map([...areaOfDay].filter(([day]) => day >= addDays(lastDay, -364) && day <= lastDay))
  // Someone who spends every weekend in the same city cannot tell the weekend from the city.
  const atWeekend = home && second ? [home, second].find(a => a.id === weekendCity(lately, home.id, second.id)) : undefined

  const { weekend, weekdays } = weekendSplit(year)
  const w = compare(weekend, weekdays)
  const atWeekends = count(tens(w?.difference ?? 0))
  found.push(describe('weekend', w, {
    more: `${atWeekends} more steps a day at weekends`,
    fewer: `${atWeekends} fewer steps a day at weekends`,
    unclear: 'No clear difference between weekends and weekdays',
    topic: 'Weekends against weekdays',
    needs: '10 of each, from five weeks or more',
    basedOn: `${counted(weekend.length, 'weekend day')} and ${counted(weekdays.length, 'weekday')}`,
    note: atWeekend && `You spend most weekends in ${inSentence(atWeekend)}, so the city can be the reason too.`,
    leftOut: markedIn(everyDay),
  }))

  if (home && second) {
    const [a, b] = atWeekend === second ? [second, home] : [home, second]
    // Only weekdays tell the two cities apart when the weekends always belong to one of them.
    const rows = atWeekend ? weekdays : year
    const [inA, inB] = [daysIn(a, rows), daysIn(b, rows)]
    const allRows = atWeekend ? weekendSplit(everyDay).weekdays : everyDay
    const c = compare(inA, inB)
    const between = count(tens(c?.difference ?? 0))
    const kind = atWeekend ? 'weekday' : 'day'
    found.push(describe('cities', c, {
      // The middle day, and not the average that Cities shows. The two can differ when some days are very long.
      more: `On a typical ${kind}, ${between} more steps in ${inSentence(a)} than in ${inSentence(b)}`,
      fewer: `On a typical ${kind}, ${between} fewer steps in ${inSentence(a)} than in ${inSentence(b)}`,
      unclear: `No clear difference between ${kind}s in ${inSentence(a)} and ${inSentence(b)}`,
      topic: `${atWeekend ? 'Weekdays' : 'Days'} in ${inSentence(a)} against ${inSentence(b)}`,
      needs: '10 of each, from five stays or more',
      basedOn: `${counted(inA.length, kind)} in ${inSentence(a)} and ${inB.length} in ${inSentence(b)}`,
      leftOut: markedIn(daysIn(a, allRows)) + markedIn(daysIn(b, allRows)),
    }))
  } else if (home) {
    const atHome = daysIn(home)
    const away = year.filter(d => areaOfDay.has(d.date) && areaOfDay.get(d.date) !== home.id)
    const c = compare(away, atHome)
    const whenAway = count(tens(c?.difference ?? 0))
    found.push(describe('away', c, {
      more: `${whenAway} more steps a day away from ${inSentence(home)}`,
      fewer: `${whenAway} fewer steps a day away from ${inSentence(home)}`,
      unclear: `No clear difference between days away and days in ${inSentence(home)}`,
      topic: `Days away from ${inSentence(home)}`,
      needs: '10 of each, from five trips or more',
      basedOn: `${counted(away.length, 'day')} away and ${atHome.length} in ${inSentence(home)}`,
      leftOut: markedIn(everyDay.filter(d => areaOfDay.has(d.date))),
    }))
  }

  // Only weekdays, because weekends change both screen time and steps by themselves.
  const screenOn = new Map(screen.map(d => [d.date, d.value]))
  const both = year.filter(d => !isWeekend(d.date) && screenOn.has(d.date))
  const bothAll = everyDay.filter(d => !isWeekend(d.date) && screenOn.has(d.date))
  if (both.length) {
    const middle = median(both.map(d => screenOn.get(d.date)!))
    const c = compare(both.filter(d => screenOn.get(d.date)! > middle), both.filter(d => screenOn.get(d.date)! <= middle))
    const onScreen = count(tens(c?.difference ?? 0))
    found.push(describe('screen', c, {
      more: `${onScreen} more steps on weekdays with more screen time`,
      fewer: `${onScreen} fewer steps on weekdays with more screen time`,
      unclear: 'Screen time and steps show no clear link',
      topic: 'Steps on weekdays with more screen time',
      // Half of them have more screen time than the others, and each half needs ten.
      needs: '20, from several weeks',
      basedOn: counted(both.length, 'weekday'),
      note: 'This is a pattern, not proof of a cause.',
      leftOut: markedIn(bothAll),
    }))
  }
  return found.filter(i => i !== undefined)
}
