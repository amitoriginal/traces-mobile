import { describe, expect, it } from 'vitest'
import { mergePhotos } from '../src/data/merge'
import { photos } from './madeUp'

describe('a photo from abroad that was written down again at home', () => {
  // The clocks there, and the ones at home. In Europe both are put forward in summer, and in most other places neither is.
  it.each([
    ['Greece in summer', '37.9838 | 23.7275', '2026-07-10T18:00:00+03:00', '2026-07-10T17:00:00+02:00'],
    ['Greece in winter', '37.9838 | 23.7275', '2026-12-10T18:00:00+02:00', '2026-12-10T17:00:00+01:00'],
    ['Finland in summer', '60.1699 | 24.9384', '2026-07-10T18:00:00+03:00', '2026-07-10T17:00:00+02:00'],
    ['Tunis in summer, where nobody changes a clock', '36.8065 | 10.1815', '2026-07-10T18:00:00+01:00', '2026-07-10T19:00:00+02:00'],
    ['Palermo in summer, not far from there', '38.1157 | 13.3615', '2026-07-10T18:00:00+02:00', '2026-07-10T17:00:00+01:00'],
    ['Crete in summer, as far south as Tunis', '35.3387 | 25.1442', '2026-07-10T18:00:00+03:00', '2026-07-10T17:00:00+02:00'],
    ['Milan in summer, as far west as Tunis', '45.4642 | 9.1900', '2026-07-10T18:00:00+02:00', '2026-07-10T17:00:00+01:00'],
    ['Milan in winter, with a home in Athens', '45.4642 | 9.1900', '2026-01-10T18:00:00+01:00', '2026-01-10T19:00:00+02:00'],
    ['Johannesburg, where July is winter', '-26.2041 | 28.0473', '2026-07-10T18:00:00+02:00', '2026-07-10T19:00:00+03:00'],
    ['Seoul in summer, with a home in Sydney', '37.5665 | 126.9780', '2026-07-10T18:00:00+09:00', '2026-07-10T19:00:00+10:00'],
    ['Lima in July, with a home in New York', '-12.0464 | -77.0428', '2026-07-10T18:00:00-05:00', '2026-07-10T19:00:00-04:00'],
    ['Istanbul in winter', '41.0082 | 28.9784', '2026-12-10T18:00:00+03:00', '2026-12-10T16:00:00+01:00'],
    ['Portugal in summer', '38.7223 | -9.1393', '2026-07-10T18:00:00+01:00', '2026-07-10T19:00:00+02:00'],
    ['Scotland in summer', '55.9533 | -3.1883', '2026-07-10T18:00:00+01:00', '2026-07-10T19:00:00+02:00'],
    ['Dubai in summer', '25.2048 | 55.2708', '2026-07-10T18:00:00+04:00', '2026-07-10T19:00:00+05:00'],
    ['Dubai in winter', '25.2048 | 55.2708', '2026-12-10T18:00:00+04:00', '2026-12-10T19:00:00+05:00'],
    ['Penang, whose clocks are far ahead of the sun', '5.4141 | 100.3288', '2026-07-10T18:00:00+08:00', '2026-07-10T16:00:00+06:00'],
    ['New York in summer', '40.7128 | -74.0060', '2026-07-10T18:00:00-04:00', '2026-07-10T17:00:00-05:00'],
    ['New York in summer, with a home in Ireland', '40.7128 | -74.0060', '2026-07-10T18:00:00-04:00', '2026-07-10T23:00:00+01:00'],
    ['Kathmandu, 45 minutes off everyone else', '27.7172 | 85.3240', '2026-07-10T18:00:00+05:45', '2026-07-10T17:15:00+05:00'],
    ['New York in winter', '40.7128 | -74.0060', '2026-12-10T18:00:00-05:00', '2026-12-10T17:00:00-06:00'],
  ])('keeps the time of %s, in any order', (_, at, there, home) => {
    for (const times of [[there, home], [home, there]]) expect(mergePhotos([], photos(...times.map(t => `${t} | ${at}`))).photos.map(p => p.time)).toEqual([there])
  })
})

it('counts a photo once whose position was read in two ways, and two that were taken in the same second in two places', () => {
  const at = (lat: number, lon: number) => `2026-07-10T18:00:00+02:00 | ${lat} | ${lon}`
  // Written with more digits or fewer, the last one differs. That is about a meter.
  const [one, other] = [at(48.208204, 16.373846), at(48.20821, 16.37384)]
  const kept = [[one, other], [other, one]].map(lines => mergePhotos([], photos(...lines)).photos.map(p => p.key))
  expect(kept[0]).toHaveLength(1)
  expect(kept[1]).toEqual(kept[0])
  const [stored] = photos(one)
  expect(mergePhotos([stored!], photos(other)).gone.length + mergePhotos(photos(other), [stored!]).gone.length).toBe(1)
  // Twenty meters apart, someone else took it.
  expect(mergePhotos([], photos(one, at(48.2084, 16.373846))).photos).toHaveLength(2)
})
