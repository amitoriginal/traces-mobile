import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addDays, toDayKey } from '../src/data/dates'
import { db, deleteEverything, loadFiles, nameArea } from '../src/data/db'
import { mergeDays } from '../src/data/merge'
import { makePoint, parseHealth, parseNumber, parsePlaces, parseScreenTime } from '../src/data/parse'
import type { Dataset } from '../src/data/types'
import { buildModel } from '../src/model'
import { findAreas } from '../src/stats/areas'
import { lastFullDay } from '../src/stats/daily'

const today = toDayKey(new Date())
const yesterday = addDays(today, -1)
const dataset = (part: Partial<Dataset>): Dataset => ({ isSample: false, days: [], points: [], screen: [], events: [], areaNames: [], spotNames: [], dayNotes: [], tripNames: [], ...part })
const place = (day: string, lat = 47.38, lon = 8.54) => makePoint(`${day}T09:00:00Z`, day, lat, lon, 'log', 'Zurich')

beforeEach(deleteEverything)

describe('days that were still in progress when saved', () => {
  const morning = parseHealth(`saved ${yesterday}T08:00:00Z\nsteps\n${addDays(yesterday, -1)}\n${yesterday}\n7000\n200`)

  it('are left out, even when newer places exist', () => {
    const model = buildModel(dataset({ days: morning.days, points: [place(today)] }))!
    expect(model.steps.map(d => d.date)).toEqual([addDays(yesterday, -1)])
    expect(model.unfinished).toMatchObject({ date: yesterday, steps: 200, isToday: false })
  })

  it('count once a later save has them in full', () => {
    const later = parseHealth(`saved ${today}T08:00:00Z\nsteps\n${yesterday}\n${today}\n8200\n300`)
    const model = buildModel(dataset({ days: mergeDays(morning.days, later.days) }))!
    expect(model.steps.at(-1)).toEqual({ date: yesterday, value: 8200 })
    expect(model.unfinished).toMatchObject({ date: today, steps: 300 })
  })
})

describe('dates', () => {
  it('in the future do not move the last full day', () => {
    expect(lastFullDay(dataset({ points: [place('2099-05-01'), place(yesterday)] }), today)).toBe(yesterday)
  })

  it('that do not exist are reported, never stored', () => {
    const places = parsePlaces('2026-13-45T08:00:00Z | 47.3 | 8.5\n2026-02-30T08:00:00Z | 47.3 | 8.5', 'log')
    expect(places.points).toEqual([])
    expect(places.problems).toHaveLength(1)
    expect(parseHealth('steps\n2026-13-45\n5000').days).toEqual([])
    expect(parseScreenTime('Safari (1h)', 'screentime-2026-13-45.txt').screen).toEqual([])
  })
})

describe('Health values', () => {
  it('that were not grouped by day are refused with advice', () => {
    const parsed = parseHealth('steps\n2026-12-15T08:00:00Z\n2026-12-15T12:00:00Z\n2026-12-15T18:00:00Z\n900\n2500\n1200')
    expect(parsed.days).toEqual([])
    expect(parsed.problems[0]).toContain('Group by')
  })

  it('with three decimals are not read as thousands', () => {
    expect(parseHealth('steps\n2026-12-15\n842.318').days[0].steps).toBe(842)
    expect(parseHealth('steps\n2026-12-15\n12.318').days[0].steps).toBe(12318)
  })

  it('count days without stairs as zero floors', () => {
    const parsed = parseHealth('steps\n2026-12-14\n2026-12-15\n5000\n6000\nfloors\n2026-12-15\n10')
    expect(parsed.days.map(d => d.floors)).toEqual([0, 10])
    expect(parseHealth('steps\n2026-12-15\n5000').days[0].floors).toBeUndefined()
  })
})

it('reads the minus sign that some regions use', () => expect(parseNumber('−9,14', 'decimal')).toBe(-9.14))

it('shows places that were saved today', () => {
  const model = buildModel(dataset({ points: [place(today)] }))!
  expect(model.lastPlaceDay).toBe(today)
})

describe('area names', () => {
  it('use the nearest name', () => {
    const names = [{ id: 'a', lat: 47.2, lon: 8.54, name: 'Far' }, { id: 'b', lat: 47.39, lon: 8.54, name: 'Near' }]
    expect(findAreas([place(today)], names).areas[0].name).toBe('Near')
  })

  it('replace an older name for the same area', async () => {
    await nameArea({ id: '47.3,8.5', lat: 47.34, lon: 8.54 }, 'Home')
    await nameArea({ id: '47.4,8.5', lat: 47.38, lon: 8.54 }, 'Zurich')
    expect((await db.areaNames.toArray()).map(n => n.name)).toEqual(['Zurich'])
  })
})

it('keeps the in-progress mark through storage', async () => {
  await loadFiles([new File([`saved ${today}T08:00:00Z\nsteps\n${yesterday}\n${today}\n7000\n200`], 'health-a.txt')])
  expect((await db.days.toArray()).map(d => d.inProgress ?? false)).toEqual([false, true])
})
