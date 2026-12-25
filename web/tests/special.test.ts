import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, formatClock, formatDay } from '../src/data/dates'
import { parsePlaces } from '../src/data/parse'
import { makeSample } from '../src/data/sample'
import type { Dataset, DayKey, DayRecord, PlacePoint, ScreenRecord } from '../src/data/types'
import { buildModel } from '../src/model'
import { randomFrom } from '../src/stats/daily'
import { findDays, specialFor } from '../src/stats/diary'
import { lastLike } from '../src/stats/special'
import type { NameNear } from '../src/data/cityNames'
import { modelOf, plain } from './madeUp'

const dataset = (part: Partial<Dataset>): Dataset => ({ isSample: false, days: [], points: [], screen: [], events: [], areaNames: [], spotNames: [], dayNotes: [], tripNames: [], ...part })

const VIENNA = '48.2082 | 16.3738 | Vienna'
const OFFICE = '48.2300 | 16.4100 | Vienna'
const GRAZ = '47.0707 | 15.4395 | Graz'
const LINZ = '48.3069 | 14.2858 | Linz'
const SALZBURG = '47.8095 | 13.0550 | Salzburg'
const HOME = { id: 'h', lat: 48.2082, lon: 16.3738, name: 'Home', kind: 'home' as const }

/** So many days in a row, with what each of them holds. */
const run = <T>(from: DayKey, count: number, make: (day: DayKey, i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(addDays(from, i), i))
const walked = (from: DayKey, steps: number[], more: Partial<DayRecord> = {}): DayRecord[] => steps.map((n, i) => ({ date: addDays(from, i), steps: n, ...more }))
const saves = (...lines: string[]): PlacePoint[] => parsePlaces(lines.join('\n'), 'log').points
const photos = (...lines: string[]): PlacePoint[] => parsePlaces(lines.join('\n'), 'photo').points
/** So many photos at one place on a day, seconds apart. */
const shot = (day: DayKey, count: number, place = VIENNA) => run(day, count, (_, i) => `${day}T12:00:${String(i).padStart(2, '0')}Z | ${place}`)
/** A day with saves every four hours, all at one place. */
const stay = (day: DayKey, place = VIENNA) => ['08', '12', '16', '20'].map(h => `${day}T${h}:00:00Z | ${place}`)
const said = (event: string) => `${VIENNA} | battery 64 | charger No | focus  | event ${event}`

/** What made each day different, by day, as the kind and the words. */
function told(part: Partial<Dataset>) {
  const all = buildModel(dataset({ ...part, points: [...(part.points ?? [])].sort((a, b) => a.time.localeCompare(b.time)) }), 'all')!.diary()
  return Object.fromEntries(all.filter(d => d.specials.length).map(d => [d.day, d.specials.map(s => plain(s.detail ? `${s.title} | ${s.detail}` : s.title))]))
}
const date = (day: DayKey) => formatDay(day, { day: 'numeric', month: 'short' })
const withYear = (day: DayKey) => formatDay(day, { day: 'numeric', month: 'short', year: 'numeric' })

describe('when it was last like this', () => {
  it('is the same answer as looking at every day before, with and without gaps', () => {
    const random = randomFrom(5)
    for (let round = 0; round < 40; round++) {
      const values = run('2025-01-01', 120, day => ({ day, value: Math.floor(random() * 12) })).filter(() => random() < 0.8)
      const gap = Math.floor(random() * 3)
      const slow = values.map((v, i) => {
        let start = i
        while (start > 0 && daysBetween(values[start - 1].day, values[start].day) <= gap + 1) start--
        const since = values.slice(start, i).findLast(b => b.value >= v.value)?.day
        return { ...v, days: daysBetween(since ?? values[start].day, v.day), ...(since ? { since } : start ? {} : { never: true }) }
      })
      expect(lastLike(values, gap)).toEqual(slow)
    }
  })
})

describe('steps, floors and photos', () => {
  /** Two months of days that are never worth a word. */
  const quiet = Array<number>(60).fill(4000)
  const most = (steps: number, when: string, day?: DayKey, usual = 4000) => `Most steps ${when} | ${steps.toLocaleString()} steps${day ? `, usually ${usual.toLocaleString()} on a ${formatDay(day, { weekday: 'long' })}` : ''}`

  it('are special when the last day with at least as many is two months ago', () => {
    const steps = [20_000, ...quiet, 15_000, ...quiet.slice(0, 50), 7500]
    expect(told({ days: walked('2026-01-01', steps) })).toEqual({
      '2026-01-01': [most(20_000, 'in Traces')],
      '2026-03-03': [most(15_000, `since ${date('2026-01-01')}`, '2026-03-03')],
    })
  })

  it('say how far back it is known when no day was like it, from thirty days on', () => {
    expect(told({ days: walked('2026-01-01', [...quiet.slice(0, 30), 9000, ...quiet, 15_000]) })).toEqual({ '2026-01-31': [most(9000, 'in 30 days')], '2026-04-02': [most(15_000, 'in Traces', '2026-04-02')] })
    expect(told({ days: walked('2026-01-01', [...quiet.slice(0, 29), 9000, ...quiet, 15_000]) })['2026-01-30']).toBeUndefined()
    expect(told({ days: walked('2025-01-01', [...Array<number>(400).fill(4000), 9000, 15_000]) })['2026-02-05']).toEqual([most(9000, 'in 13 months', '2026-02-05')])
  })

  it('know the day that nothing has beaten, but not from a few weeks only', () => {
    expect(told({ days: walked('2026-01-01', [4000, 9000, ...quiet]) })).toEqual({ '2026-01-02': [most(9000, 'in Traces')] })
    expect(told({ days: walked('2026-01-01', [4000, 9000, ...quiet.slice(0, 50)]) })).toEqual({})
  })

  it('never look across a missing day, which could have had more', () => {
    const days = walked('2026-01-01', [20_000, ...quiet, ...quiet, 15_000]).filter(d => d.date !== '2026-01-20')
    expect(told({ days })['2026-05-02']).toEqual([most(15_000, 'in 3 months', '2026-05-02')])
    // After a gap, 41 known days are not enough. Otherwise every gap would be followed by a day with "the most".
    expect(told({ days: [...days.slice(0, 60), { date: '2026-03-02', steps: 12_000 }, ...days.slice(61)] })['2026-03-02']).toBeUndefined()
  })

  it('say nothing about few steps, or about a day that is still going on', () => {
    expect(told({ days: walked('2026-01-01', [...quiet, 4900]) })).toEqual({})
    const days = walked('2026-01-01', [...quiet, 15_000])
    expect(told({ days: days.map((d, i) => (i === 60 ? { ...d, inProgress: true as const } : d)) })).toEqual({})
  })

  it('show the year when it was another one', () => {
    expect(told({ days: walked('2025-12-01', [20_000, ...quiet, 15_000]) })['2026-01-31']).toEqual([most(15_000, `since ${withYear('2025-12-01')}`, '2026-01-31')])
  })

  it('name what lies longest ago first', () => {
    const days = walked('2026-01-01', [...quiet.slice(0, 5), 20_000, ...quiet, 15_000], { floors: 3 })
    days[1].floors = 30
    days[66].floors = 20
    expect(told({ days })['2026-03-08']).toEqual([`Most floors since ${date('2026-01-02')} | 20 floors`, most(15_000, `since ${date('2026-01-06')}`, '2026-03-08')])
    // Nothing has beaten either of them, so where someone was comes before how much.
    const points = photos(...run('2026-01-01', 66, day => shot(day, 1)).flat(), ...shot('2026-03-08', 1, SALZBURG))
    expect(told({ days: walked('2026-01-01', [...quiet, ...quiet.slice(0, 6), 15_000]), points })['2026-03-08']).toEqual(['Farthest from home in Traces | 250 km, Salzburg', most(15_000, 'in Traces', '2026-03-08'), 'New in Traces: Salzburg'])
  })

  it('know a day with twice the usual steps for its weekday, unless it had the most anyway', () => {
    // Sundays are quiet, so 11,000 steps on one are special, although every other day has more.
    const days = run('2026-01-05', 126, (day, i) => ({ date: day, steps: i === 0 ? 13_000 : i % 7 === 6 ? 5000 : 12_000 }))
    days[125].steps = 11_000
    const sunday = formatDay(days[125].date, { weekday: 'long' })
    expect(told({ days })[days[125].date]).toEqual([`Twice the steps of your usual ${sunday} | ${(11_000).toLocaleString()} steps, usually ${(5000).toLocaleString()}`])
    days[125].steps = 30_000
    expect(told({ days })[days[125].date]).toEqual([most(30_000, 'in Traces', days[125].date, 5000)])
  })

  it('end the search for photos where they are missing for over three weeks', () => {
    const often = run('2026-03-01', 14, (_, i) => shot(addDays('2026-03-01', i * 5), 3)).flat()
    expect(told({ points: photos(...shot('2026-02-26', 20), ...often, ...shot('2026-05-08', 12)) })['2026-05-08']).toEqual([`Most photos since ${date('2026-02-26')} | 12 photos`])
    expect(told({ points: photos(...shot('2026-02-01', 20), ...often, ...shot('2026-05-08', 12)) })['2026-05-08']).toEqual(['Most photos in 68 days | 12 photos'])
  })
})

describe('places that photos know', () => {
  const daily = (from: DayKey, count: number) => run(from, count, day => shot(day, 1)).flat()

  it('are new in Traces, but not in the first thirty days', () => {
    const lines = [...daily('2026-01-01', 80), ...shot('2026-01-20', 2, GRAZ), ...shot('2026-03-22', 2, LINZ)]
    expect(told({ points: photos(...lines) })['2026-03-22']).toContain('New in Traces: Linz')
    expect(told({ points: photos(...lines) })['2026-01-20']).toBeUndefined()
  })

  it('are named again after ninety days', () => {
    const lines = [...daily('2026-01-01', 120), ...shot('2026-01-20', 2, GRAZ), ...shot('2026-03-01', 2, GRAZ), ...shot('2026-05-05', 1), ...shot('2026-06-02', 2, GRAZ)]
    // 93 days after 1 March, but the 28 days before 2 June are unknown, so someone could have been there in between.
    expect(told({ points: photos(...lines) })['2026-06-02']?.some(t => t.includes('again'))).toBeFalsy()
    const known = told({ points: photos(...lines, ...daily('2026-05-06', 27)) })
    expect(known['2026-06-02']).toContain(`Graz again, last on ${date('2026-03-01')}`)
    expect(known['2026-03-01']).toBeUndefined()
  })

  it('can be the farthest from home, rounded to ten kilometers', () => {
    const lines = [...daily('2026-01-01', 135), ...shot('2026-01-05', 2, SALZBURG), ...shot('2026-03-10', 2, LINZ), ...shot('2026-05-15', 2, GRAZ)]
    const all = told({ points: photos(...lines) })
    expect(all['2026-01-05']).toEqual(['Farthest from home in Traces | 250 km, Salzburg'])
    expect(all['2026-03-10']).toContain(`Farthest from home since ${date('2026-01-05')} | 150 km, Linz`)
    expect(all['2026-05-15']).toContain(`Farthest from home since ${date('2026-03-10')} | 140 km, Graz`)
  })

  it('are not far while the other city of everyday life is farther away', () => {
    const lines = run('2026-01-01', 90, (day, i) => shot(day, 1, i % 7 < 2 ? VIENNA : SALZBURG)).flat()
    expect(told({ points: photos(...lines, ...shot('2026-04-01', 2, LINZ)) })).toEqual({ '2026-04-01': ['New in Traces: Linz'] })
  })
})

describe('places that a shortcut saves', () => {
  const office = { id: 'o', lat: 48.23, lon: 16.41, name: 'Office', kind: 'work' as const }
  const atWork = (day: DayKey) => [`${day}T08:00:00Z | ${VIENNA}`, `${day}T12:00:00Z | ${OFFICE}`, `${day}T16:00:00Z | ${OFFICE}`, `${day}T20:00:00Z | ${VIENNA}`]

  it('are not visited by someone who only passes through', () => {
    const days = run('2026-01-01', 60, day => stay(day)).flat()
    const drive = ['2026-03-02T08:00:00Z | ' + VIENNA, '2026-03-02T11:00:00Z | ' + LINZ, '2026-03-02T14:00:00Z | ' + SALZBURG, '2026-03-02T20:00:00Z | ' + SALZBURG]
    expect(told({ points: saves(...days, ...drive) })['2026-03-02']).toContain('New in Traces: Salzburg')
    expect(told({ points: [...saves(...days, ...drive), ...photos('2026-03-02T11:05:00Z | ' + LINZ)] })['2026-03-02']).toContain('New in Traces: Linz and Salzburg')
  })

  it('make a whole day at home special after two months without one', () => {
    const points = saves(...stay('2026-01-01'), ...run('2026-01-02', 65, atWork).flat(), ...stay('2026-03-08'), ...stay('2026-03-09'))
    const days = walked('2026-01-01', Array<number>(80).fill(3000))
    expect(told({ points, days, spotNames: [HOME, office] })).toEqual({ '2026-03-08': [`First whole day at home since ${date('2026-01-01')}`] })
    // A photo taken somewhere else, or a long walk between two saves, means that the day was not spent at home.
    expect(told({ points: [...points, ...photos(`2026-03-08T17:00:00Z | ${OFFICE}`)], days, spotNames: [HOME, office] })['2026-03-08']).toBeUndefined()
    expect(told({ points, days: days.map(d => (d.date === '2026-03-08' ? { ...d, steps: 4500 } : d)), spotNames: [HOME, office] })['2026-03-08']).toBeUndefined()
  })

  it('count the days at a named place, but only round numbers, and not at work', () => {
    const cafe = { id: 'c', lat: 48.2, lon: 16.36, name: 'Café Süd' }
    const visits = run('2026-01-01', 120, (day, i) => (i % 9 === 0 ? [...stay(day), `${day}T14:00:00Z | 48.2000 | 16.3600 | Vienna`] : stay(day))).flat()
    const counted = (kind?: 'work') => Object.entries(told({ points: saves(...visits), spotNames: [HOME, { ...cafe, ...(kind ? { kind } : {}) }] })).filter(([, t]) => t.some(x => x.includes('day at Café')))
    expect(counted()).toEqual([[addDays('2026-01-01', 81), [`10th day at Café Süd in Traces | First on ${date('2026-01-01')}`]]])
    expect(counted('work')).toEqual([])
  })

  it('tell the most places in one day', () => {
    const busy = (day: DayKey, places: number) => run(day, places, (_, i) => `${day}T${String(8 + i).padStart(2, '0')}:00:00Z | ${(48.2 + i * 0.01).toFixed(4)} | 16.3738 | Vienna`)
    const points = saves(...busy('2026-01-01', 7), ...run('2026-01-02', 60, day => stay(day)).flat(), ...busy('2026-03-03', 6))
    expect(told({ points })).toEqual({ '2026-01-01': ['Most places in Traces | 7 places in a day'], '2026-03-03': [`Most places since ${date('2026-01-01')} | 6 places in a day`] })
  })

  it('tell the first weekend somewhere else, and the longest trip once it is over', () => {
    // Eleven weeks: five days in Vienna, weekends in Graz. One weekend stays in Vienna, and a trip follows.
    const monday = '2026-01-05'
    const where = (i: number) => (i >= 72 && i <= 75 ? SALZBURG : i % 7 < 5 || Math.floor(i / 7) === 8 ? VIENNA : GRAZ)
    const all = told({ points: saves(...run(monday, 78, (day, i) => stay(day, where(i))).flat()) })
    const sunday = (week: number) => addDays(monday, week * 7 + 6)
    expect(all[sunday(8)]).toEqual(['First weekend in Vienna in 56 days'])
    expect(all[addDays(monday, 75)]).toContain('Longest trip in Traces | 4 days away')
    // Still away on the last day, so it could get longer.
    expect(told({ points: saves(...run(monday, 76, (day, i) => stay(day, where(i))).flat()) })[addDays(monday, 75)]?.some(t => t.includes('trip'))).toBeFalsy()
  })
})

describe('places and weekends that are no star', () => {
  const only = (part: Partial<Dataset>, day: DayKey, word: string, near?: NameNear) => modelOf({ ...part, points: part.points ?? [] }, near).diary().find(d => d.day === day)!.specials.map(s => s.title).filter(t => t.includes(word))
  const at = (day: DayKey, place: string) => saves(...stay(day, place))

  it('calls a place by the city nearby, and says nothing of one that nobody can name', () => {
    const near: NameNear = lat => (lat < 47.5 ? { text: 'near Graz', city: 'Graz' } : undefined)
    const [graz, somewhere, last] = ['2026-03-07', '2026-03-10', '2026-03-12']
    const points = [...run('2026-01-05', 60, day => at(day, VIENNA)).flat(), ...at(graz, '47.0707 | 15.4395'), ...at(somewhere, '50.9000 | 10.1000'), ...at(last, VIENNA)]
    expect([graz, somewhere].map(day => only({ points }, day, 'New', near))).toEqual([['New in Traces: near Graz'], []])
  })

  it('says nothing about home on the first day out after many at home', () => {
    const out = '2026-03-10'
    const points = run('2026-01-01', 70, day => at(day, day === out ? GRAZ : VIENNA)).flat()
    expect(only({ points, days: run('2026-01-01', 70, date => ({ date, steps: 900 })), spotNames: [HOME] }, out, 'at home')).toEqual([])
  })

  it('takes a weekend for one in a city, or away, only when both days were', () => {
    // Twelve weeks: weekdays in Vienna, weekends in Graz, and a trip in the third week. Then one weekend of its own.
    const sunday = addDays('2026-01-04', 77)
    const weekend = (saturdayAt: string, sundayAt: string) => {
      const where = (day: DayKey, i: number) => (day === addDays(sunday, -1) ? saturdayAt : day === sunday ? sundayAt : i === 16 || i === 17 ? SALZBURG : i % 7 >= 5 ? GRAZ : VIENNA)
      return only({ points: run('2026-01-05', 84, (day, i) => at(day, where(day, i))).flat() }, sunday, 'weekend')
    }
    expect([weekend(VIENNA, VIENNA), weekend(LINZ, LINZ)].map(all => all.length)).toEqual([1, 1])
    expect([weekend(VIENNA, GRAZ), weekend(LINZ, GRAZ), weekend(VIENNA, LINZ), weekend(GRAZ, GRAZ)]).toEqual([[], [], [], []])
  })
})

describe('sleep, the car and the screen', () => {
  const night = (day: DayKey, bed: string, up: string) => [`${addDays(day, -1)}T${bed}:00Z | ${said('sleep')}`, `${day}T${up}:00Z | ${said('wake up')}`]
  const nights = (count: number) => run('2026-01-02', count, day => night(day, '22:30', '07:00')).flat()

  it('know the earliest morning, the latest evening and the longest night', () => {
    const early = told({ points: saves(...nights(40), ...night('2026-02-11', '22:20', '05:10')) })
    expect(early).toEqual({ '2026-02-11': [`Earliest wake-up in 40 days | ${plain(formatClock(310))}`] })
    // Going to bed at half past one belongs to the evening before.
    const late = [`2026-02-11T01:30:00Z | ${said('sleep')}`, `2026-02-11T07:30:00Z | ${said('wake up')}`]
    expect(told({ points: saves(...nights(40), ...late) })).toEqual({ '2026-02-10': [`Latest bedtime in 40 days | ${plain(formatClock(90))}`] })
    expect(told({ points: saves(...nights(40), ...night('2026-02-11', '21:30', '07:15')) })).toEqual({ '2026-02-11': ['Longest night in 40 days | 9h 45m'] })
  })

  it('take no nap for a night, and say nothing after a week without these words', () => {
    for (const until of ['14:30', '16:45']) {
      const nap = [`2026-02-11T13:00:00Z | ${said('sleep')}`, `2026-02-11T${until}:00Z | ${said('wake up')}`]
      expect(told({ points: saves(...nights(40), ...nap) }), until).toEqual({})
    }
    expect(told({ points: saves(...nights(40), ...night('2026-02-20', '22:20', '05:10')) })).toEqual({})
  })

  it('know a night by its hours, whatever sleep comes after it', () => {
    const sleep = (from: string, until: string) => [`2026-02-11T${from}:00Z | ${said('sleep')}`, `2026-02-11T${until}:00Z | ${said('wake up')}`]
    const early = { '2026-02-11': [`Earliest wake-up in 40 days | ${plain(formatClock(310))}`] }
    for (const nap of [sleep('10:00', '13:00'), sleep('13:00', '14:30')]) expect(told({ points: saves(...nights(40), ...night('2026-02-11', '22:20', '05:10'), ...nap) })).toEqual(early)
    // From five in the morning to three in the afternoon is no usual night, and no longest one.
    expect(told({ points: saves(...nights(40), ...sleep('05:00', '15:00')) })).toEqual({})
    // Whoever went back to sleep got up later, and nobody knows when. So that morning doesn't stand against the next one.
    const back = [`2026-02-11T05:00:00Z | ${said('wake up')}`, `2026-02-11T05:30:00Z | ${said('sleep')}`]
    expect(told({ points: saves(...nights(40), ...back, ...night('2026-02-12', '22:20', '05:10')) })['2026-02-12']).toEqual([`Earliest wake-up in 41 days | ${plain(formatClock(310))}`])
  })

  it('know the longest ride in the car, and no other connection', () => {
    const connected = (what: string, day: DayKey, until: string) => [`${day}T08:00:00Z | ${said(`${what} connected`)}`, `${day}T${until}:00Z | ${said(`${what} disconnected`)}`]
    const rides = (what: string) => saves(...run('2026-01-01', 12, (_, i) => connected(what, addDays('2026-01-01', i * 4), '08:25')).flat(), ...connected(what, '2026-02-20', '10:10'))
    expect(told({ points: rides('Car') })).toEqual({ '2026-02-20': ['Longest car ride in 50 days | 2h 10m'] })
    expect(told({ points: rides('Headphones') })).toEqual({})
  })

  it('know the least time on the screen and a day without an app, but never the most', () => {
    const used = (day: DayKey, app: string, minutes: number): ScreenRecord => ({ date: day, app, seconds: minutes * 60 })
    const screen = run('2026-01-01', 45, (day, i) => [used(day, 'Maps', i === 44 ? 300 : 60), ...(i === 40 ? [] : [used(day, 'Messages', 60)])]).flat()
    // The last day is still going on for the app, because it is the newest one, and is over once another one follows.
    expect(told({ screen, days: walked('2026-01-01', Array<number>(46).fill(0)) })).toEqual({ '2026-02-10': ['Least screen time in 40 days | 1h 00m', 'First day without Messages in 40 days'] })
  })
})

describe('searching for what made days different', () => {
  const data = dataset({
    days: walked('2026-01-01', [20_000, ...Array<number>(60).fill(4000), 15_000]),
    points: photos(...run('2026-01-01', 62, day => (day === '2026-02-20' ? shot(day, 2, SALZBURG) : shot(day, 1))).flat()),
    spotNames: [HOME],
  })
  const diary = buildModel(data, 'all')!.diary()
  const found = (text: string) => findDays(diary, text).map(d => d.day)

  it('finds them by their words', () => {
    expect(found('most steps')).toEqual(['2026-03-03', '2026-01-01'])
    expect(found('farthest from home')).toEqual(['2026-02-20'])
    expect(found('new in traces salzburg')).toEqual(['2026-02-20'])
    expect(found('most steps 2025')).toEqual([])
  })

  it('leaves them out of any other search', () => {
    // "Farthest from home" would be found by the name of the place, and "since 1 Jan" by a month it only mentions.
    expect(found('home')).toHaveLength(61)
    expect(found('home')).not.toContain('2026-02-20')
    expect(found('steps')).toEqual([])
    expect(found(formatDay('2026-01-01', { month: 'long' }))).toHaveLength(31)
  })

  it('shows the one that was looked for', () => {
    const away = diary.find(d => d.day === '2026-02-20')!
    expect(specialFor(away)!.kind).toBe('far')
    expect(specialFor(away, 'new')!.kind).toBe('first')
    expect(specialFor(away, 'salzburg')!.kind).toBe('far')
    expect(specialFor(diary.find(d => d.day === '2026-02-21')!)).toBeUndefined()
  })
})

it('says something about few days of the sample, and never the same kind twice about one', () => {
  const diary = buildModel(makeSample('2026-12-16'), 'all')!.diary()
  const special = diary.filter(d => d.specials.length)
  expect(special.length / diary.length).toBeGreaterThan(0.03)
  expect(special.length / diary.length).toBeLessThan(0.2)
  for (const d of special) expect(new Set(d.specials.map(s => s.kind)).size, d.day).toBe(d.specials.length)
})
