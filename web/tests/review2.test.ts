import { describe, expect, it } from 'vitest'
import { mergeEvents } from '../src/data/merge'
import { parseCalendar, parsePlaces, parseScreenTime } from '../src/data/parse'
import type { Dataset } from '../src/data/types'
import { buildModel } from '../src/model'
import { tellDay } from '../src/stats/day'
import { mapBubbles } from '../src/stats/mapData'
import { findSpots } from '../src/stats/spots'

const dataset = (part: Partial<Dataset>): Dataset => ({ isSample: false, days: [], points: [], screen: [], events: [], areaNames: [], spotNames: [], dayNotes: [], tripNames: [], ...part })
const story = (events: string, day: string) => {
  const model = buildModel(dataset({ events: parseCalendar(events).events, points: parsePlaces('2026-12-14T09:00:00Z | 47.38 | 8.54 | Zurich', 'log').points }))!
  return tellDay(model.data, day, model.spots, model.spotOf)
}

describe('events over several days', () => {
  it('show on every day they cover', () => {
    const trip = '2026-12-10T00:00:00Z | 2026-12-14T23:59:00Z | Trip'
    expect(['2026-12-09', '2026-12-10', '2026-12-12', '2026-12-14', '2026-12-15'].map(d => story(trip, d).allDay.length)).toEqual([0, 1, 1, 1, 0])
  })

  it('that end at midnight do not touch the next day', () => {
    expect(story('2026-12-10T00:00:00Z | 2026-12-11T00:00:00Z | Holiday', '2026-12-11').allDay).toEqual([])
    expect(story('2026-12-10T22:00:00Z | 2026-12-11T00:00:00Z | Film', '2026-12-11').events).toEqual([])
  })

  it('with times are cut at midnight on both sides', () => {
    const fair = '2026-12-10T09:00:00Z | 2026-12-12T17:00:00Z | Fair'
    expect(['2026-12-10', '2026-12-11', '2026-12-12'].map(d => story(fair, d).events.map(e => [e.from, e.to])[0])).toEqual([[540, 1440], [0, 1440], [0, 1020]])
  })
})

it('removes a canceled meeting when nothing else is left that day', () => {
  const read = (text: string) => parseCalendar(text).events
  const before = read('saved 2026-12-15T21:00:00Z\n2026-12-13T09:00:00Z | 2026-12-13T10:00:00Z | A\n2026-12-15T09:00:00Z | 2026-12-15T10:00:00Z | Canceled')
  const after = read('saved 2026-12-16T21:00:00Z\n2026-12-13T09:00:00Z | 2026-12-13T10:00:00Z | A\n2026-12-16T09:00:00Z | 2026-12-16T10:00:00Z | B')
  expect(mergeEvents(before, [after]).map(e => e.title).sort()).toEqual(['A', 'B'])
})

describe('the screen layer', () => {
  const points = parsePlaces(['10', '12', '13'].map(d => `2026-12-${d}T08:00:00Z | 47.38 | 8.54 | Zurich`).join('\n'), 'log').points
  const daily = ['12', '13'].flatMap(d => parseScreenTime('Safari (1h)', `screentime-2026-12-${d}.txt`).screen)

  it('keeps showing areas up close when there is no hourly data', () => {
    const model = buildModel(dataset({ points, screen: daily }))!
    expect(mapBubbles(model, 'screen', true)).toMatchObject([{ kind: 'area', value: 3600 }])
  })

  it('counts only days that have screen time', () => {
    const model = buildModel(dataset({ points, screen: daily }))!
    expect(mapBubbles(model, 'screen', false)[0].days).toBe(2)
  })
})

it('joins nearby places with the same name', () => {
  const { points } = parsePlaces('2026-12-15T08:00:00Z | 47.3812 | 8.54\n2026-12-15T09:00:00Z | 47.3791 | 8.54\n2026-12-15T10:00:00Z | 47.40 | 8.54', 'log')
  const { spotOf } = findSpots(points, [{ id: 'a', lat: 47.3812, lon: 8.54, name: 'Home' }, { id: 'b', lat: 47.3791, lon: 8.54, name: 'Home' }, { id: 'c', lat: 47.4, lon: 8.54, name: 'Home' }])
  const [first, second, far] = points.map(p => spotOf.get(p.key))
  expect(first).toBe(second)
  expect(far).not.toBe(first)
})

it('never takes an extra for the city', () => {
  const [point] = parsePlaces('2026-12-15T08:00:00Z | 47.38 | 8.54 | weather 12°C Cloudy', 'log').points
  expect(point.city).toBeUndefined()
  expect(point.weather).toBe('12°C Cloudy')
})
