// What an independent review of the diary found on 23 December 2026. Each of these went wrong before.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, formatDay, toDayKey } from '../src/data/dates'
import { db, deleteEverything, loadFiles } from '../src/data/db'
import { mergePhotos } from '../src/data/merge'
import { parseCalendar, parsePlaces } from '../src/data/parse'
import type { Dataset } from '../src/data/types'
import { buildModel } from '../src/model'
import { tellDay } from '../src/stats/day'
import { daysAt, eventsFound, findDays, tellTrip } from '../src/stats/diary'
import { mapBubbles } from '../src/stats/mapData'
import { plain } from './madeUp'

const dataset = (part: Partial<Dataset>): Dataset => ({ isSample: false, days: [], points: [], screen: [], events: [], areaNames: [], spotNames: [], dayNotes: [], tripNames: [], ...part })
const file = (name: string, text: string) => new File([text], name)
const VIENNA = '48.2082 | 16.3738 | Vienna'
const saves = (...lines: string[]) => parsePlaces(lines.join('\n'), 'log').points
const photos = (...lines: string[]) => parsePlaces(lines.join('\n'), 'photo').points
const homeDays = Array.from({ length: 40 }, (_, i) => addDays('2026-02-01', i))
const atHome = homeDays.map(d => `${d}T08:00:00+01:00 | ${VIENNA}`)

describe('a photo from a camera with a wrong clock', () => {
  const future = addDays(toDayKey(new Date()), 3650)
  const points = [...saves(...atHome), ...photos(`${future}T10:00:00+01:00 | 41.9028 | 12.4964`, `${addDays(future, 5)}T10:00:00+01:00 | 48.2082 | 16.3738`)]
  const model = buildModel(dataset({ points }), 'all')!

  it('makes no trip that nobody has been on yet', () => {
    expect(model.trips).toEqual([])
  })

  it('is no visit, so the Map, its list and the diary agree', () => {
    const [vienna] = mapBubbles(model, 'time', false)
    const visits = daysAt(model, { kind: 'area', id: vienna.id })
    expect(visits.size).toBe(40)
    expect(model.diary().filter(d => visits.has(d.day))).toHaveLength(40)
    expect(visits.has(addDays(future, 5))).toBe(false)
  })
})

describe('moments', () => {
  const told = (day: string, ...lines: [string, string][]) => {
    const model = buildModel(dataset({ points: saves(...lines.map(([time, event]) => `${time} | ${VIENNA} | event ${event}`)) }))!
    const story = tellDay(model.data, day, model.spots, model.spotOf)
    return { sleeps: story.sleeps.map(s => [s.from, s.to]), moments: story.entries.filter(e => e.kind === 'moment').map(e => [e.minute, e.title, e.until, e.detail && plain(e.detail)]) }
  }

  it('keep a night after getting up again for a moment', () => {
    const night: [string, string][] = [['2026-03-02T23:10:00+01:00', 'sleep'], ['2026-03-02T23:12:00+01:00', 'wake up'], ['2026-03-02T23:14:00+01:00', 'sleep'], ['2026-03-03T07:00:00+01:00', 'wake up']]
    expect(told('2026-03-03', ...night)).toEqual({ sleeps: [[0, 420]], moments: [[420, 'Woke up', undefined, '7h 46m after going to sleep']] })
    // Another word for the same, a few seconds later, is still one event.
    expect(told('2026-03-02', ['2026-03-02T23:10:00+01:00', 'sleep'], ['2026-03-02T23:10:07+01:00', 'bedtime']).moments).toHaveLength(1)
  })

  it('count the hours that really passed, over a clock change and over a flight', () => {
    expect(told('2026-03-29', ['2026-03-28T23:00:00+01:00', 'sleep'], ['2026-03-29T07:00:00+02:00', 'wake up']).moments).toEqual([[420, 'Woke up', undefined, '7h 00m after going to sleep']])
    expect(told('2026-03-11', ['2026-03-10T22:00:00+01:00', 'sleep'], ['2026-03-11T08:00:00+04:00', 'wake up']).moments).toEqual([[480, 'Woke up', undefined, '7h 00m after going to sleep']])
  })

  it('make no ride out of the start of one and the end of another', () => {
    expect(told('2026-03-03', ['2026-03-03T08:40:00+01:00', 'Car connected'], ['2026-03-03T18:50:00+01:00', 'Car disconnected']).moments).toEqual([[520, 'Car connected', undefined, undefined], [1130, 'Car disconnected', undefined, undefined]])
    expect(told('2026-03-03', ['2026-03-03T08:00:00+01:00', 'Airplane Mode on'], ['2026-03-03T18:00:00+01:00', 'Airplane Mode off']).moments).toEqual([[480, 'Airplane Mode on', 1080, undefined]])
  })
})

describe('loading', () => {
  beforeEach(deleteEverything)
  const stored = async () => (await db.points.orderBy('day').toArray()).map(p => p.time)
  const abroad = file('photos-2026-12-13.txt', '2026-12-12T15:00:00+01:00 | 48.2082 | 16.3738\n2026-12-12T22:00:00+01:00 | 48.2082 | 16.3738')
  const backHome = file('photos-2026-12-20.txt', '2026-12-12T18:00:00+04:00 | 48.2082 | 16.3738\n2026-12-13T01:00:00+04:00 | 48.2082 | 16.3738')

  it('keeps each photo once when the phone was in another time zone, with the time of its place, in any order', async () => {
    const times = ['2026-12-12T15:00:00+01:00', '2026-12-12T22:00:00+01:00']
    for (const order of [[abroad, backHome], [backHome, abroad]]) {
      await deleteEverything()
      await loadFiles(order)
      expect((await stored()).sort()).toEqual(times)
      // One after the other, and then again, changes nothing either.
      await deleteEverything()
      for (const f of [...order, ...order]) await loadFiles([f], { again: true })
      expect((await stored()).sort()).toEqual(times)
    }
  })

  it('keeps two photos apart that only share their place or their time', () => {
    const three = photos('2026-12-12T15:00:00+01:00 | 48.2082 | 16.3738', '2026-12-12T15:00:01+01:00 | 48.2082 | 16.3738', '2026-12-12T15:00:00+01:00 | 48.2090 | 16.3738')
    expect(mergePhotos([], three)).toEqual({ photos: three, gone: [] })
  })

  it('keeps an event when another shortcut saves in the same second', async () => {
    const line = (event: string) => `2026-03-03T08:24:10+01:00 | ${VIENNA} | battery 97 | charger Yes | focus  | event ${event}`
    for (const lines of [[line('Car connected'), line('')], [line(''), line('Car connected')]]) {
      await deleteEverything()
      await loadFiles([file('places-2026-03.txt', lines.join('\n'))])
      expect((await db.points.toArray()).map(p => p.event)).toEqual(['Car connected'])
    }
  })
})

describe('the diary', () => {
  it('finds an event of several days on each of them', () => {
    const events = parseCalendar('2026-02-02 | 2026-02-05 | Conference\n2026-02-10T20:00:00+01:00 | 2026-02-11T00:00:00+01:00 | Late show\n2026-03-01 | 2046-03-01 | Subscription').events
    const diary = buildModel(dataset({ points: saves(...atHome), events }))!.diary()
    expect(findDays(diary, 'conference').map(d => d.day)).toEqual(['2026-02-05', '2026-02-04', '2026-02-03', '2026-02-02'])
    expect(findDays(diary, 'late show').map(d => d.day)).toEqual(['2026-02-10'])
    expect(findDays(diary, 'subscription').at(-1)!.day).toBe('2026-03-01')
  })

  it('takes the numbers of a date only from dates', () => {
    const [may, march] = ['2019-05-01', '2026-03-01'].map(d => formatDay(d, { month: 'long' }))
    const away = Array.from({ length: 9 }, (_, i) => `${addDays('2019-05-10', i)}T12:00:00+02:00 | 46.6000 | 13.0000`)
    const events = parseCalendar('2026-03-04T10:00:00+01:00 | 2026-03-04T11:00:00+01:00 | Q1 planning\n2026-03-05T10:00:00+01:00 | 2026-03-05T11:00:00+01:00 | 1:1 with Ana\n2026-03-06T10:00:00+01:00 | 2026-03-06T11:00:00+01:00 | Room 101').events
    const dayNotes = [{ day: '2026-03-08', note: `6 friends for dinner, the first of ${march}` }]
    const diary = buildModel(dataset({ points: [...photos(...away), ...saves(...atHome)], events, dayNotes }))!.diary()
    const found = (text: string) => findDays(diary, text).map(d => d.day)
    expect(found(`13 ${may} 2019`)).toEqual(['2019-05-13'])
    expect(found(`6 ${may} 2019`)).toEqual([])
    expect(found(`1 ${march}`)).toEqual(['2026-03-01'])
    // With a month, a number means a day and nothing in a note.
    expect(found(`6 ${march}`)).toEqual(['2026-03-06'])
    expect(found(may)).toHaveLength(9)
    // Without a month, a number can also be a word of its own in a text.
    expect(found('room 101')).toEqual(['2026-03-06'])
    expect(found('6 friends')).toEqual(['2026-03-08'])
    expect(eventsFound(diary.find(d => d.day === '2026-03-05')!, `1 ${march}`)).toEqual([])
  })

  it('says for how many days of a trip the steps are known, and when it is not over', () => {
    const today = toDayKey(new Date())
    const [first, second, third] = [addDays(today, -2), addDays(today, -1), today]
    const home = Array.from({ length: 60 }, (_, i) => `${addDays(first, -i - 1)}T08:00:00Z | ${VIENNA}`)
    const graz = [first, second, third].map(d => `${d}T00:01:00Z | 47.0707 | 15.4395 | Graz`)
    const points = saves(...home, ...graz).sort((a, b) => a.day.localeCompare(b.day))
    const model = buildModel(dataset({ points, days: [{ date: first, steps: 9000 }, { date: third, steps: 700, inProgress: true }] }))!
    const story = tellTrip(model, model.tripOf(second)!, model.diary())
    expect(story.days).toHaveLength(3)
    expect(story.steps).toEqual({ value: 9700, days: 2, unfinished: true })
    expect(story.km).toBeUndefined()
  })
})
