import { expect, it } from 'vitest'
import { parseFile } from '@web/data/parse'
import { byClock, recordsOf, stepsFrom, yearText } from '../src/collect/steps'

const TODAY = '2026-12-16'

it('takes days from Health as the web app takes them from a file', () => {
  expect(recordsOf([
    { date: '2026-12-14', steps: 8012.4, metres: 5812.4, floors: 6 },
    { date: '2026-12-15', steps: 6540, metres: 4600 },
    { date: '2026-12-16', steps: 5321 },
    { date: '2026-12-17', steps: 1 },
  ], TODAY)).toEqual([
    { date: '2026-12-14', steps: 8012, distanceKm: 5.812, floors: 6 },
    // A day without stairs has none, and one that isn't over yet says so.
    { date: '2026-12-15', steps: 6540, distanceKm: 4.6, floors: 0 },
    { date: '2026-12-16', steps: 5321, floors: 0, inProgress: true },
  ])
  // Without any floors at all, the phone doesn't count them, and that is not zero.
  expect(recordsOf([{ date: '2026-12-14', steps: 10 }], TODAY)).toEqual([{ date: '2026-12-14', steps: 10 }])
  expect(recordsOf([{ date: '2026-12-14' }], TODAY)).toEqual([])
})

it('reads the last week again, and everything when there is nothing yet', () => {
  expect(stepsFrom([{ date: '2026-12-01', steps: 1 }, { date: '2026-12-15', steps: 1 }, { date: '2026-12-16', distanceKm: 1 }], TODAY)).toBe('2026-12-08')
  expect(stepsFrom([{ date: '2026-12-16', distanceKm: 1 }], TODAY)).toBeUndefined()
})

it('writes a year that the reader takes back as it was, with its first day', () => {
  const days = [{ date: '2025-12-31', steps: 1 }, { date: '2026-01-01', steps: 4102, distanceKm: 2.9 }, { date: '2026-01-02', steps: 8012, distanceKm: 5.812, floors: 6 }, { date: '2026-01-03', steps: 6540, distanceKm: 4.6, floors: 0 }]
  const { problems, days: read } = parseFile('health-2026.txt', yearText('2026', days, '2026-12-16T21:30:00.000Z'))
  expect(problems).toEqual([])
  expect(read).toEqual([{ ...days[1], floors: 0 }, days[2], days[3]])
})

it('writes a moment by the clock of the phone', () => {
  const zone = process.env.TZ
  const evening = new Date('2026-12-17T02:30:05.000Z')
  const seen = ['America/New_York', 'Asia/Kolkata', 'UTC', 'America/St_Johns'].map(name => {
    process.env.TZ = name
    return byClock(evening)
  })
  process.env.TZ = zone
  if (zone === undefined) delete process.env.TZ
  expect(seen).toEqual(['2026-12-16T21:30:05-05:00', '2026-12-17T08:00:05+05:30', '2026-12-17T02:30:05+00:00', '2026-12-16T23:00:05-03:30'])
})
