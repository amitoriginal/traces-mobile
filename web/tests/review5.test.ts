import { describe, expect, it } from 'vitest'
import type { NameNear } from '../src/data/cityNames'
import { addDays, formatClock, weekday } from '../src/data/dates'
import type { DayKey, PlacePoint, ScreenRecord } from '../src/data/types'
import { inLine } from '../src/stats/areas'
import { sameDateIn } from '../src/stats/onThisDay'
import { at, date, GRAZ, HOME, memories, modelOf, MORNING_NOON_NIGHT, OFFICE, photos, plain, run, said, SALZBURG, saves, shot, stars, track, VIENNA, WORK } from './madeUp'

// What an independent review found in the stars and in On this day, on 23 December 2026. Each test fails without its fix.

describe('a photo dated to the year 1', () => {
  it('leaves On this day working', () => {
    expect(sameDateIn(999, '2026-12-23')).toBe('0999-12-23')
    const points = photos(`0001-01-01T00:00:00Z | ${VIENNA}`, ...shot('2025-12-23', 3, VIENNA), ...shot('2026-12-20', 3, VIENNA))
    expect(memories({ points }, '2026-12-23').map(m => m.line.day)).toEqual(['2025-12-23'])
  })
})

describe('two areas near one city', () => {
  it('are named differently', () => {
    const near: NameNear = (_lat, lon, taken) => ({ city: 'Berlin', text: taken?.has('near Berlin') ? `near ${lon < 13.3 ? 'Potsdam' : 'Bernau'}` : 'near Berlin' })
    const points = photos(...run('2026-01-01', 40, day => shot(day, 1, '48.2082 | 16.3738')).flat(), ...shot('2026-02-20', 3, '52.6800 | 13.5900'), ...shot('2026-02-20', 2, '52.3900 | 13.0600').map(l => l.replace('T12', 'T14')))
    const there = modelOf({ points }, near).diary().find(d => d.day === '2026-02-20')!.areas.map(inLine)
    expect(there.length).toBeGreaterThanOrEqual(2)
    expect(new Set(there).size).toBe(there.length)
  })
})

describe('"new" and "again"', () => {
  it('are said of a single place and of a trip too', () => {
    const flat = '48.2000 | 16.3300 | Vienna'
    const spotNames = [HOME, { id: 'a', lat: 48.2, lon: 16.33, name: "Anna's flat" }]
    const visits = saves(...run('2026-01-01', 200, day => [...at(day, MORNING_NOON_NIGHT, day === '2026-03-10' ? GRAZ : VIENNA), ...(['2026-03-20', '2026-07-01'].includes(day) ? at(day, ['17'], flat) : [])]).flat())
    const all = stars({ points: visits, spotNames })
    expect(['2026-03-10', '2026-03-20', '2026-07-01'].map(day => all[day].filter(s => /New|again/.test(s)))).toEqual([['New in Traces: Graz'], ["New in Traces: Anna's flat"], [`Anna's flat again, last on ${date('2026-03-20')}`]])
    const trips = saves(...run('2026-01-01', 130, day => at(day, MORNING_NOON_NIGHT, ['2026-01-20', '2026-01-21', '2026-05-05'].includes(day) ? GRAZ : VIENNA)).flat())
    expect(stars({ points: trips })['2026-05-05']).toContain(`Graz again, last on ${date('2026-01-21')}`)
  })

  const home = (from: DayKey, count: number, except: DayKey[] = []) => run(from, count, day => (except.includes(day) ? [] : at(day, MORNING_NOON_NIGHT, VIENNA))).flat()
  const weekend = [...at('2026-10-31', MORNING_NOON_NIGHT, GRAZ), ...at('2026-11-01', MORNING_NOON_NIGHT, GRAZ)]

  it('know a day that left only one save there', () => {
    const out = [...at('2026-09-05', ['07', '09', '21'], VIENNA), ...at('2026-09-05', ['15'], GRAZ)]
    const points = saves(...home('2026-07-01', 130, ['2026-09-05', '2026-10-31', '2026-11-01']), ...out, ...weekend)
    expect(stars({ points })['2026-10-31'].filter(s => s.startsWith('New'))).toEqual([])
    expect(stars({ points })['2026-09-05'].filter(s => s.startsWith('New'))).toEqual([])
  })

  it('know a day that only photos tell of', () => {
    const points = [...saves(...home('2026-07-01', 130, ['2026-10-31', '2026-11-01']), ...weekend), ...photos(...shot('2026-09-05', 2, GRAZ))]
    expect(stars({ points })['2026-10-31'].filter(s => s.startsWith('New'))).toEqual([])
    const earlier = [...saves(...home('2026-01-01', 200, ['2026-01-10', '2026-07-04']), ...at('2026-01-10', MORNING_NOON_NIGHT, GRAZ), ...at('2026-07-04', MORNING_NOON_NIGHT, GRAZ)), ...photos(...shot('2026-03-02', 2, GRAZ))]
    expect(stars({ points: earlier })['2026-07-04']).toContain(`Graz again, last on ${date('2026-03-02')}`)
  })

  it('say nothing of a place that nobody could have saved before', () => {
    // Photos of every day, one of them at the office in July, and saves only from December on.
    const points = [
      ...photos(...run('2026-01-01', 356, day => shot(day, 1, VIENNA)).flat(), `2026-07-15T12:30:00Z | ${OFFICE}`),
      ...saves(...run('2026-12-07', 16, day => [...at(day, ['08', '20'], VIENNA), ...at(day, ['11', '15'], OFFICE)]).flat()),
    ]
    const all = Object.values(stars({ points, spotNames: [HOME, { ...WORK, kind: 'friends' as const }] })).flat()
    expect(all.filter(s => s.includes('again'))).toEqual([])
  })

  it('call no place the farthest while a photo was taken farther away', () => {
    const points = [...saves(...home('2026-07-01', 130, ['2026-10-31', '2026-11-01']), ...weekend), ...photos(...shot('2026-08-08', 1, '41.9028 | 12.4964 | Rome'))]
    expect(Object.values(stars({ points })).flat().filter(s => s.startsWith('Farthest'))).toEqual([`Farthest from home since ${date('2026-08-08')} | 140 km, Graz`])
  })
})

describe('"in Traces"', () => {
  it('is never said of a trip while photos tell of a longer one', () => {
    const points = [
      ...photos(...run('2025-05-01', 14, day => shot(day, 2, SALZBURG)).flat()),
      ...saves(...run('2026-08-01', 120, day => at(day, MORNING_NOON_NIGHT, day >= '2026-11-09' && day <= '2026-11-12' ? GRAZ : VIENNA)).flat()),
    ]
    expect(stars({ points })['2026-11-12'].filter(s => s.includes('trip'))).toEqual(['Longest trip in 103 days | 4 days away'.replace('103 days', '3 months')])
    // Two trips with nothing known in between can have been one, which is longer than either.
    const torn = photos(...run('2025-05-01', 3, day => shot(day, 2, SALZBURG)).flat(), ...run('2025-05-06', 2, day => shot(day, 2, SALZBURG)).flat())
    const saved = points.filter(p => p.source === 'log')
    expect(stars({ points: [...torn, ...saved] })['2026-11-12'].filter(s => s.includes('in Traces'))).toEqual([])
    // A day at home in between tells them apart, and then four days are the longest.
    expect(stars({ points: [...torn, ...photos(...shot('2025-05-04', 1)), ...saved] })['2026-11-12']).toContain('Longest trip in Traces | 4 days away')
  })

  it('is never said of places while a day with photos had more, and a track is no list of places', () => {
    const busy = (day: DayKey, count: number, hour = 8) => run(day, count, (_, i) => `${day}T${String(hour + Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00Z | ${(48.2 + i * 0.01).toFixed(4)} | 16.3738 | Vienna`)
    const quiet = saves(...run('2026-03-01', 90, day => at(day, MORNING_NOON_NIGHT, VIENNA)).flat())
    const day = '2026-05-20'
    const mostPlaces = (points: PlacePoint[]) => (stars({ points })[day] ?? []).filter(s => s.startsWith('Most places'))
    expect(mostPlaces([...quiet, ...saves(...busy(day, 6))])).toEqual([expect.stringMatching(/^Most places in Traces/)])
    expect(mostPlaces([...quiet, ...saves(...busy(day, 6)), ...photos(...busy('2025-06-01', 12))])).toEqual([expect.stringMatching(/^Most places in 80 days/)])
    const drive = track(...busy(day, 100))
    expect(mostPlaces([...quiet, ...drive])).toEqual([])
  })

  it('needs a month of days, however far apart they lie', () => {
    const few = photos(...run('2025-12-01', 10, day => shot(day, 1, VIENNA)).flat(), ...shot('2026-12-01', 12, VIENNA))
    expect(stars({ points: few })['2026-12-01']).toEqual([])
  })
})

describe('a whole day at home', () => {
  const atWork = (day: DayKey) => [...at(day, ['08', '20'], VIENNA), ...at(day, ['11', '15'], OFFICE)]
  const day = '2026-03-20'
  const told = (hours: string[], steps?: number) => stars({
    points: saves(...run('2026-01-01', 78, atWork).flat(), ...at(day, hours, VIENNA), ...atWork('2026-03-21')),
    days: [...(steps === undefined ? [] : [{ date: day, steps }]), { date: '2026-04-01', steps: 100 }],
    spotNames: [HOME, WORK],
  })[day].filter(s => s.startsWith('First whole'))

  it('needs saves all through the day', () => {
    expect(told(['09', '15', '21'], 900)).toEqual(['First whole day at home in 78 days'])
    // At the office from half past nine to six, with the save at three skipped.
    expect(told(['07:00', '07:20', '09:00', '21:00', '22:40'], 900)).toEqual([])
    expect(told(['07:00', '10:00', '13:00'], 900)).toEqual([])
  })

  it('waits for the steps, which are saved by hand', () => {
    expect(told(['09', '15', '21'])).toEqual([])
    expect(told(['09', '15', '21'], 9000)).toEqual([])
  })
})

describe('On this day', () => {
  const calm = (from: DayKey, count: number) => run(from, count, day => at(day, MORNING_NOON_NIGHT, VIENNA)).flat()

  it('never brings back a day marked as sick, whatever its star says', () => {
    const atWork = (day: DayKey) => [...at(day, ['08', '20'], VIENNA), ...at(day, ['11', '15'], OFFICE)]
    const part = {
      points: saves(...run('2025-01-01', 80, day => (day === '2025-03-15' ? at(day, MORNING_NOON_NIGHT, VIENNA) : atWork(day))).flat()),
      days: run('2025-01-01', 80, day => ({ date: day, steps: day === '2025-03-15' ? 320 : 5000 })),
      spotNames: [HOME, WORK],
    }
    const model = modelOf(part)
    expect(model.diary().find(d => d.day === '2025-03-15')!.specials.map(s => s.kind)).toContain('home')
    expect(memories(part, '2026-03-15').map(m => m.plain)).toEqual([false])
    expect(memories({ ...part, dayNotes: [{ day: '2025-03-15', mark: 'sick' }] }, '2026-03-15').map(m => m.plain)).toEqual([true])
    expect(memories({ ...part, dayNotes: [{ day: '2025-03-15', mark: 'sick', note: 'Soup from Lena' }] }, '2026-03-15').map(m => m.plain)).toEqual([false])
  })

  it('takes a place of every week for an ordinary day, so it hides nothing better', () => {
    const gym = '48.1900 | 16.3500 | Vienna'
    const points = [...saves(...calm('2025-10-01', 100), ...run('2025-10-01', 100, day => (weekday(day) === 1 ? at(day, ['18'], gym) : [])).flat()), ...photos(...shot('2025-12-25', 7, VIENNA))]
    const part = { points, spotNames: [HOME, { id: 'g', lat: 48.19, lon: 16.35, name: 'Gym', kind: 'sport' as const }] }
    // The 23rd is a Tuesday with the gym, and two days later is Christmas.
    expect(memories(part, '2026-12-23').map(m => m.line.day)).toEqual(['2025-12-25'])
    expect(memories(part, '2026-11-11').map(m => m.plain)).toEqual([true])
  })

  it('says the date when 29 February shows the 28th', () => {
    const part = { points: saves(...calm('2023-02-01', 40)), dayNotes: [{ day: '2023-02-28', note: 'Carnival' }] }
    expect(memories(part, '2024-02-29').map(m => [m.line.day, m.exact])).toEqual([['2023-02-28', false]])
    expect(memories(part, '2024-02-28').map(m => [m.line.day, m.exact])).toEqual([['2023-02-28', true]])
  })
})

describe('missing days', () => {
  it('end the search for screen time and for days at home', () => {
    const used = (day: DayKey, minutes: number): ScreenRecord => ({ date: day, app: 'Maps', seconds: minutes * 60 })
    const screen = [...run('2026-01-01', 80, (day, i) => used(day, i === 68 ? 55 : 200)).filter(r => r.date !== '2026-02-10' && r.date !== '2026-02-11'), used('2026-04-20', 10)]
    // 27 days after the gap. Before it, a day could have had less.
    expect(stars({ screen, days: [{ date: '2026-05-01', steps: 1 }] })['2026-03-10']).toEqual([])
    const atWork = (day: DayKey) => [...at(day, ['08', '20'], VIENNA), ...at(day, ['11', '15'], OFFICE)]
    const home = (day: DayKey) => at(day, MORNING_NOON_NIGHT, VIENNA)
    const points = (missing?: DayKey) => saves(...run('2026-01-01', 70, day => (day === missing ? [] : day === '2026-01-01' || day === '2026-03-08' ? home(day) : atWork(day))).flat())
    const days = run('2026-01-01', 70, day => ({ date: day, steps: 3000 }))
    const spotNames = [HOME, WORK]
    expect(stars({ points: points(), days, spotNames })['2026-03-08']).toEqual([`First whole day at home since ${date('2026-01-01')}`])
    expect(stars({ points: points('2026-02-01'), days, spotNames })['2026-03-08']).toEqual([])
  })

  it('leave the length of a trip open', () => {
    const away = (day: DayKey) => day >= '2026-03-02' && day <= '2026-03-11'
    const points = (missing?: DayKey) => saves(...run('2025-12-01', 130, day => (day === missing ? [] : at(day, MORNING_NOON_NIGHT, away(day) ? GRAZ : VIENNA))).flat())
    const trip = (missing?: DayKey) => Object.entries(stars({ points: points(missing) })).flatMap(([day, all]) => all.filter(s => s.includes('trip')).map(s => `${day}: ${s}`))
    expect(trip()).toEqual(['2026-03-11: Longest trip in Traces | 10 days away'])
    // Without the day before it, or one in the middle, nobody knows how long it was.
    expect(trip('2026-03-06')).toEqual([])
    expect(trip('2026-03-01')).toEqual([])
    expect(trip('2026-03-12')).toEqual([])
  })
})

describe('a night and a ride', () => {
  const nights = (count: number) => run('2026-01-02', count, day => [said(addDays(day, -1), '22:30', 'sleep'), said(day, '07:00', 'wake up')]).flat()
  const night = (...lines: [DayKey, string, string][]) => stars({ points: saves(...nights(40), ...lines.map(l => said(...l))) })

  it('stay one night when someone gets up for a moment', () => {
    const [before, day] = ['2026-02-10', '2026-02-11']
    for (const [up, down] of [['03:00', '03:20'], ['02:00', '02:20']]) {
      const all = night([before, '22:30', 'sleep'], [day, up, 'wake up'], [day, down, 'sleep'], [day, '07:00', 'wake up'])
      expect([all[before], all[day]]).toEqual([[], []])
    }
    // Up for hours in between: nobody can say when the night was over.
    const all = night([before, '20:30', 'sleep'], [day, '00:30', 'wake up'], [day, '04:00', 'sleep'], [day, '09:30', 'wake up'])
    expect([all[before], all[day]]).toEqual([[], []])
    // The pieces of one night add up.
    expect(night([before, '21:00', 'sleep'], [day, '03:00', 'wake up'], [day, '03:20', 'sleep'], [day, '07:20', 'wake up'])[day]).toEqual(['Longest night in 40 days | 10h 00m'])
    expect(night([before, '22:20', 'sleep'], [day, '05:10', 'wake up'])[day]).toEqual([`Earliest wake-up in 40 days | ${plain(formatClock(310))}`])
  })

  it('take as long as they really did, also over a change of the clocks', () => {
    const rides = run('2026-01-20', 12, (_, i) => [said(addDays('2026-01-20', i * 5), '08:00', 'Car connected'), said(addDays('2026-01-20', i * 5), '08:25', 'Car disconnected')]).flat()
    const change = [said('2026-03-29', '01:30', 'Car connected', '+01:00'), said('2026-03-29', '03:15', 'Car disconnected', '+02:00')]
    expect(stars({ points: saves(...rides, ...change) })['2026-03-29']).toEqual(['Longest car ride in 68 days | 45m'])
  })
})
