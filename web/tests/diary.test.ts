import { describe, expect, it, vi } from 'vitest'
import { addDays, formatDay, startOfDay, toDayKey } from '../src/data/dates'
import { parseCalendar, parsePlaces } from '../src/data/parse'
import { makeSample } from '../src/data/sample'
import type { Dataset } from '../src/data/types'
import { buildModel } from '../src/model'
import { lastSeen, tellDay } from '../src/stats/day'
import { daysAt, eventsFound, findDays, tellTrip, tripTitle } from '../src/stats/diary'
import { mapBubbles } from '../src/stats/mapData'
import { listed } from '../src/ui/format'
import { plain } from './madeUp'

const dataset = (part: Partial<Dataset>): Dataset => ({ isSample: false, days: [], points: [], screen: [], events: [], areaNames: [], spotNames: [], dayNotes: [], tripNames: [], ...part })
const VIENNA = '48.2082 | 16.3738 | Vienna'
const OFFICE = '48.2300 | 16.4100 | Vienna'
const GRAZ = '47.0707 | 15.4395 | Graz'
const CAFE = '47.0760 | 15.4210 | Graz'

/** A made-up person at home in Vienna, with two days in Graz in March and a photo from Salzburg the summer before. */
const atHome = Array.from({ length: 40 }, (_, i) => addDays('2026-02-01', i)).filter(d => !['2026-03-06', '2026-03-07', '2026-03-08'].includes(d))
const places = [
  ...atHome.flatMap(d => [`${d}T08:00:00Z | ${VIENNA}`, `${d}T21:00:00Z | ${VIENNA}`]),
  `2026-03-03T10:00:00Z | ${OFFICE}`,
  `2026-03-06T08:00:00Z | ${VIENNA}`, `2026-03-06T12:00:00Z | ${GRAZ}`, `2026-03-06T19:00:00Z | ${CAFE}`, `2026-03-06T22:00:00Z | ${GRAZ}`,
  `2026-03-07T09:00:00Z | ${GRAZ}`, `2026-03-07T15:00:00Z | ${CAFE}`,
]
const photos = ['2025-08-14T11:00:00Z | 47.8095 | 13.0550', '2026-03-07T15:05:00Z | 47.0760 | 15.4210', '2026-03-07T15:06:00Z | 47.0760 | 15.4210', '2026-03-10T12:00:00Z | 47.0707 | 15.4395']
const data = dataset({
  days: [{ date: '2026-03-06', steps: 9000, distanceKm: 6 }, { date: '2026-03-07', steps: 14_500, distanceKm: 10.5 }, { date: '2026-03-08', steps: 700 }],
  points: [...parsePlaces(places.join('\n'), 'log').points, ...parsePlaces(photos.join('\n'), 'photo').points].sort((a, b) => a.day.localeCompare(b.day)),
  events: parseCalendar('2026-03-04T10:00:00Z | 2026-03-04T10:30:00Z | Dentist\n2026-03-04T12:00:00Z | 2026-03-04T13:00:00Z | Lunch with Ana').events,
  spotNames: [
    { id: 'h', lat: 48.2082, lon: 16.3738, name: 'Home', kind: 'home' },
    { id: 'o', lat: 48.23, lon: 16.41, name: 'Office', kind: 'work' },
    { id: 'c', lat: 47.076, lon: 15.421, name: 'Café Süd', kind: 'friends' },
  ],
  dayNotes: [{ day: '2026-03-12', note: 'First warm evening of the year' }, { day: '2026-03-05', mark: 'sick' }],
  tripNames: [{ day: '2026-03-06', name: 'Weekend with Lena' }],
})
const model = buildModel(data)!
const diary = model.diary()
const on = (day: string) => diary.find(d => d.day === day)!
const found = (text: string) => findDays(diary, text).map(d => d.day)

describe('the diary', () => {
  it('has every day with any data, newest first', () => {
    expect(diary[0].day).toBe('2026-03-12')
    expect(diary.at(-1)!.day).toBe('2025-08-14')
    expect(diary).toHaveLength(atHome.length + 4)
  })

  it('says where a day was spent, in the order of the day', () => {
    expect(on('2026-03-06').areas.map(a => a.name)).toEqual(['Vienna', 'Graz'])
    expect(on('2026-03-06').places.map(s => s.name)).toEqual(['Café Süd'])
    expect(on('2026-03-08').areas).toEqual([])
  })

  it('leaves home out next to other named places, and names it on a day without any', () => {
    expect(on('2026-03-03').places.map(s => s.name)).toEqual(['Office'])
    expect(on('2026-03-04').places.map(s => s.name)).toEqual(['Home'])
  })

  it('takes a place from photos only on days without another save', () => {
    expect(on('2025-08-14').areas).toHaveLength(1)
    expect(on('2026-03-10').areas.map(a => a.name)).toEqual(['Vienna'])
    expect(on('2026-03-10').photos).toBe(1)
  })
})

describe('searching the diary', () => {
  it('finds places, trips, notes, marks, kinds and events, whatever the accents and capitals', () => {
    expect(found('cafe sud')).toEqual(['2026-03-07', '2026-03-06'])
    expect(found('LENA')).toEqual(['2026-03-07', '2026-03-06'])
    expect(found('warm evening')).toEqual(['2026-03-12'])
    expect(found('sick')).toEqual(['2026-03-05'])
    expect(found('work')).toEqual(['2026-03-03'])
    expect(found('dentist')).toEqual(['2026-03-04'])
    expect(eventsFound(on('2026-03-04'), 'dentist')).toEqual(['Dentist'])
  })

  it('needs every word, and takes whole words from the date', () => {
    const [march, saturday] = [formatDay('2026-03-01', { month: 'long' }), formatDay('2026-03-07', { weekday: 'long' })]
    expect(found(`graz ${saturday}`)).toEqual(['2026-03-07'])
    expect(found(`graz ${march} 2025`)).toEqual([])
    expect(found(`7 ${march} 2026`)).toEqual(['2026-03-07'])
    expect(found('2025')).toEqual(['2025-08-14'])
    // A part of a month's name could be the start of any other word.
    expect(found(march.slice(0, 4))).toEqual([])
  })

  it('shows every day for an empty search and none for an unknown word', () => {
    expect(found('  ')).toHaveLength(diary.length)
    expect(found('atlantis')).toEqual([])
  })
})

describe('the days at a place', () => {
  it('are the ones that the Map counts, with photos', () => {
    const all = buildModel(data, 'all')!
    for (const close of [false, true]) {
      for (const bubble of mapBubbles(all, 'time', close)) expect(daysAt(all, bubble).size, bubble.name).toBe(bubble.days)
    }
    const graz = model.areas.find(a => a.name === 'Graz')!
    expect([...daysAt(model, { kind: 'area', id: graz.id })].sort()).toEqual(['2026-03-06', '2026-03-07', '2026-03-10'])
  })

  it('are the ones that the Map counts in the sample too', () => {
    const sample = buildModel(makeSample(), 'all')!
    for (const bubble of [...mapBubbles(sample, 'time', false), ...mapBubbles(sample, 'time', true)]) expect(daysAt(sample, bubble).size, bubble.name).toBe(bubble.days)
  })
})

describe('a trip', () => {
  const trip = model.tripOf('2026-03-07')!
  const story = tellTrip(model, trip, diary)

  it('is called by its name, or else by where it went', () => {
    expect(tripTitle(trip, model)).toBe('Weekend with Lena')
    expect(tripTitle({ from: '2026-03-06', to: '2026-03-07' }, model)).toBe('Graz')
    expect(listed(['A', 'B', 'C', 'D', 'E'], 3)).toBe('A, B, C and 2 more')
    expect(listed(['A', 'B'], 3)).toBe('A and B')
  })

  it('runs over its days in one line of time', () => {
    expect(story.days.map(d => d.day)).toEqual(['2026-03-06', '2026-03-07'])
    expect(story.length).toBe(2 * 1440)
    // A night in the same place is one stop, from the evening to the next morning.
    expect(story.stops.map(s => [s.from, s.to])).toEqual([[480, 480], [720, 720], [1140, 1140], [1320, 1440 + 540], [1440 + 900, 1440 + 900]])
    expect(story.route.at(-1)).toMatchObject({ minute: 1440 + 906, photo: true })
  })

  it('says where the person was last seen, also in the middle of a night', () => {
    const say = (minute: number) => `${Math.floor(minute / 1440) + 1}. ${minute % 1440}`
    expect(lastSeen(story, 400, say)).toBe('No place saved yet at this time')
    expect(lastSeen(story, 1440 + 120, say)).toBe('Last saved place: Place in Graz, at 1. 1320')
    expect(lastSeen(story, 1440 + 901, say)).toBe('Last saved place: Café Süd, at 2. 900')
    expect(lastSeen(tellTrip(model, model.tripOf('2025-08-14')!, diary), 700, say)).toBe('Last photo at 1. 660')
  })

  it('adds up what its days hold', () => {
    expect(story).toMatchObject({ steps: { value: 23_500, days: 2, unfinished: false }, km: { value: 16.5, days: 2 }, photos: 2 })
    expect(tellTrip(model, model.tripOf('2025-08-14')!, diary).steps).toBeUndefined()
  })
})

describe('moments from other shortcuts', () => {
  const told = (day: string, ...lines: string[]) => {
    const { points, problems } = parsePlaces(lines.map(l => `2026-03-${l.slice(0, 2)}T${l.slice(3, 8)}:00Z | ${VIENNA} | battery 64 | charger No | focus  | event ${l.slice(9)}`).join('\n'), 'log')
    expect(problems).toEqual([])
    const m = buildModel(dataset({ points }))!
    const story = tellDay(m.data, `2026-03-${day}`, m.spots, m.spotOf)
    return { sleeps: story.sleeps.map(s => [s.from, s.to]), moments: story.entries.filter(e => e.kind === 'moment').map(e => [e.minute, e.title, e.until, e.detail && plain(e.detail)]) }
  }

  it('tell when someone went to sleep and woke up, over midnight', () => {
    const lines = ['02 23:10 sleep', '03 07:00 wake up', '03 23:30 Sleep']
    expect(told('02', ...lines)).toEqual({ sleeps: [[1390, 1440]], moments: [[1390, 'Went to sleep', undefined, undefined]] })
    expect(told('03', ...lines)).toEqual({ sleeps: [[0, 420]], moments: [[420, 'Woke up', undefined, '7h 50m after going to sleep'], [1410, 'Went to sleep', undefined, undefined]] })
  })

  it('claim no sleep when one of its ends was not saved', () => {
    expect(told('03', '03 07:00 wake up').sleeps).toEqual([])
    expect(told('03', '02 13:00 sleep', '03 07:00 wake up')).toEqual({ sleeps: [], moments: [[420, 'Woke up', undefined, undefined]] })
    expect(told('02', '02 23:10 sleep').sleeps).toEqual([])
  })

  it('join a start and its end, such as those of a car', () => {
    expect(told('03', '03 08:40 car connected', '03 09:12 car disconnected').moments).toEqual([[520, 'Car connected', 552, undefined]])
    expect(told('03', '03 22:00 Airplane Mode on', '04 06:00 Airplane Mode off').moments).toEqual([[1320, 'Airplane Mode on', undefined, undefined]])
    expect(told('04', '03 22:00 Airplane Mode on', '04 06:00 Airplane Mode off').moments).toEqual([[360, 'Airplane Mode off', undefined, undefined]])
  })

  it('take an event that two triggers saved, or a short break, as one', () => {
    expect(told('03', '03 08:40 Car connected', '03 08:41 Car connected', '03 09:12 Car disconnected').moments).toHaveLength(1)
    expect(told('03', '03 08:40 Car connected', '03 08:42 Car disconnected', '03 08:43 Car connected', '03 09:12 Car disconnected').moments).toEqual([[520, 'Car connected', 552, undefined]])
    expect(told('03', '03 08:40 Car connected', '03 09:12 Car disconnected', '03 18:00 Car connected').moments).toHaveLength(2)
  })

  it('show any other words as they were written, and nothing for a save without an event', () => {
    expect(told('03', '03 07:00 alarm stopped', '03 08:00 ').moments).toEqual([[420, 'Alarm stopped', undefined, undefined]])
  })
})

it('writes the start of a day with the time zone of this phone', () => {
  for (const day of ['2026-01-15', '2026-07-15']) {
    expect(startOfDay(day)).toMatch(/^2026-0[17]-15T00:00:00[+-]\d{2}:\d{2}$/)
    const start = new Date(startOfDay(day))
    expect([toDayKey(start), start.getHours(), start.getMinutes()]).toEqual([day, 0, 0])
  }
})

describe('a search', () => {
  const at = (...lines: string[]) => parsePlaces(lines.join('\n'), 'log').points
  const daysFor = (part: Partial<Dataset>, text: string) => findDays(buildModel(dataset(part))!.diary(), text).map(d => d.day)

  it('finds every town of a day, also when they all belong to one city', () => {
    const points = at('2026-03-04T08:00:00Z | 48.0850 | 16.2830 | Mödling', '2026-03-04T12:00:00Z | 48.2082 | 16.3738 | Vienna', '2026-03-04T18:00:00Z | 48.1200 | 16.3200 | Vösendorf', '2026-03-05T12:00:00Z | 48.2082 | 16.3738 | Vienna')
    expect([daysFor({ points }, 'mödling'), daysFor({ points }, 'vosendorf'), daysFor({ points }, 'vienna')]).toEqual([['2026-03-04'], ['2026-03-04'], ['2026-03-05', '2026-03-04']])
  })

  it('looks for a small word or a sign when there is nothing else', () => {
    const dayNotes = [{ day: '2026-03-04', note: 'Off to the lake' }, { day: '2026-03-05', note: 'Fish & chips' }, { day: '2026-03-06', note: 'Rain' }]
    const days = [{ date: '2026-03-04', steps: 1 }, { date: '2026-03-05', steps: 1 }, { date: '2026-03-06', steps: 1 }]
    expect([daysFor({ days, dayNotes }, 'the'), daysFor({ days, dayNotes }, '&'), daysFor({ days, dayNotes }, 'to the lake')]).toEqual([['2026-03-04'], ['2026-03-05'], ['2026-03-04']])
  })

  it('reads the year of a date, and which number is the month where only one can be', () => {
    const days = ['2024-12-31', '2025-12-31'].map(date => ({ date, steps: 1 }))
    for (const text of ['31.12.2025', '12/31/2025', '31.12.25', '2025-12-31', '(31.12.2025)']) expect([text, daysFor({ days }, text)]).toEqual([text, ['2025-12-31']])
    expect(daysFor({ days }, '31.12.')).toHaveLength(2)
  })

  it('finds an area by the name it was given, and by its town', () => {
    const points = parsePlaces('2026-03-04T09:00:00Z | 47.0707 | 15.4395 | Graz\n2026-03-05T09:00:00Z | 48.2082 | 16.3738 | Vienna', 'log').points
    const areaNames = [{ id: 'g', lat: 47.0707, lon: 15.4395, name: 'Grandma' }]
    for (const text of ['grandma', 'graz', '“Grandma”']) expect([text, daysFor({ points, areaNames }, text)]).toEqual([text, ['2026-03-04']])
  })

  it('names the event that a number stands in', () => {
    const events = [{ key: 'a', day: '2026-03-04', start: '2026-03-04T18:00:00', end: '2026-03-04T19:00:00', title: 'Run, 10.5 km', allDay: false, savedAt: '2026-03-04T20:00:00Z' }, { key: 'b', day: '2026-03-04', start: '2026-03-04T20:00:00', end: '2026-03-04T21:00:00', title: 'Open 24/7', allDay: false, savedAt: '2026-03-04T20:00:00Z' }]
    const [day] = findDays(buildModel(dataset({ events, days: [{ date: '2026-03-04', steps: 1 }] }))!.diary(), '24/7')
    expect(eventsFound(day!, '24/7')).toEqual(['Open 24/7'])
    // "in" is part of neither, and would be part of a dinner.
    expect(eventsFound({ ...day!, events: ['Dinner'] }, 'in 24/7')).toEqual([])
  })

  it('reads 5/9 as the phone writes it', async () => {
    const { DateTimeFormat } = Intl
    const days = [{ day: '2026-09-05' }, { day: '2026-05-09' }].map(d => ({ ...d, areas: [], places: [], photos: 0, events: [], specials: [], search: '' }))
    const read = async (language: string) => {
      vi.resetModules()
      vi.stubGlobal('Intl', { ...Intl, DateTimeFormat: function (own?: string, options?: Intl.DateTimeFormatOptions) { return new DateTimeFormat(own ?? language, options) } })
      const { findDays: find } = await import('../src/stats/diary')
      vi.unstubAllGlobals()
      return find(days, '5/9/2026').map(d => d.day)
    }
    expect(await read('en-GB')).toEqual(['2026-09-05'])
    expect(await read('en-US')).toEqual(['2026-05-09'])
  })
})
