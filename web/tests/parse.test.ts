import { describe, expect, it } from 'vitest'
import { mergeDays } from '../src/data/merge'
import { fileKind, parseFile, parseHealth, parseNumber, parsePlaces, parseScreenTime, parseTrack } from '../src/data/parse'

describe('numbers written by different regions', () => {
  it.each([
    ['5321', 'whole', 5321], ['5,321', 'whole', 5321], ['5.321', 'whole', 5321], ['12 345', 'whole', 12345],
    ['5321.6', 'whole', 5322], ['5321,4', 'whole', 5321], ['8012 count', 'whole', 8012],
    ['4.27', 'decimal', 4.27], ['4,27', 'decimal', 4.27], ['18.384', 'decimal', 18.384], ['1,234.5', 'decimal', 1234.5],
    ['-9,1393', 'decimal', -9.1393], ['nothing', 'decimal', undefined],
  ] as const)('%s as a %s number', (text, kind, expected) => expect(parseNumber(text, kind)).toBe(expected))
})

describe('Health files', () => {
  const file = `saved 2026-12-16T21:40:00+09:30
steps
2026-12-15T00:00:00+09:30
2026-12-16T00:00:00+09:30
8,012
5321
distance km
2026-12-15T00:00:00+09:30
2026-12-16T00:00:00+09:30
5,72
3.9
floors
2026-12-15
2026-12-16
7
3`

  it('pairs each list of dates with its values', () => {
    const parsed = parseHealth(file)
    expect(parsed.problems).toEqual([])
    expect(parsed.savedAt).toBe('2026-12-16T21:40:00+09:30')
    expect(parsed.days).toEqual([
      { date: '2026-12-15', steps: 8012, distanceKm: 5.72, floors: 7 },
      { date: '2026-12-16', steps: 5321, distanceKm: 3.9, floors: 3, inProgress: true },
    ])
  })

  it('leaves out the oldest day, which is cut off at the time of saving', () => {
    const parsed = parseHealth('steps\n2026-12-09\n2026-12-10\n2026-12-11\n400\n7000\n8000')
    expect(parsed.days.map(d => d.date)).toEqual(['2026-12-10', '2026-12-11'])
    expect(parsed.problems).toEqual([])
  })

  it('keeps the first day of a file for a whole year, which starts at midnight on 1 January', () => {
    const text = 'saved 2026-12-22T10:00:00+01:00\nsteps\n2025-01-01\n2025-01-02\n2025-12-31\n4100\n7000\n8000'
    expect(parseFile('health-2025.txt', text).days.map(d => d.date)).toEqual(['2025-01-01', '2025-01-02', '2025-12-31'])
    expect(parseFile('health-2026-12-22.txt', text).days.map(d => d.date)).toEqual(['2025-01-02', '2025-12-31'])
    expect(parseFile('health-history-2026-12-22.txt', text).days.map(d => d.date)).toEqual(['2025-01-02', '2025-12-31'])
  })

  it('reads a year file with spaces around the typed year, and an empty one as a year without steps', () => {
    const text = 'saved 2026-12-22T10:00:00+01:00\nsteps\n2026-01-01\n2026-01-02\n2026-01-03\n4100\n7000\n8000'
    expect(parseFile('health-2026 .txt', text).days[0].date).toBe('2026-01-01')
    expect(parseFile('health-2018.txt', 'saved 2026-12-22T10:00:00+01:00\nsteps\ndistance km\nfloors')).toMatchObject({ days: [], problems: [] })
    expect(parseFile('health-2026-12-22.txt', 'saved 2026-12-22T10:00:00+01:00\nsteps\ndistance km\nfloors').problems[0]).toContain('locked')
  })

  it('converts miles', () => expect(parseHealth('distance mi\n2026-12-15\n2').days[0].distanceKm).toBe(3.219))

  it('skips a block whose dates and values do not match, and says so', () => {
    const parsed = parseHealth(' steps: \n 2026-12-14\n2026-12-15\n5000\nfloors\n2026-12-15\n4 ')
    expect(parsed.days).toEqual([{ date: '2026-12-15', floors: 4 }])
    expect(parsed.problems[0]).toMatch(/^Steps: 2 dates but 1 value,/)
  })

  it('explains dates in the wrong format', () => {
    expect(parseHealth('steps\n16 Dec 2026 at 12:00 AM\n5321').problems.join(' ')).toContain('ISO 8601')
  })

  it('explains an empty save from a locked phone', () => {
    expect(parseHealth('saved 2026-12-16T21:40:00Z\nsteps\ndistance km\nfloors').problems[0]).toContain('locked')
  })
})

describe('combining saves', () => {
  it('keeps the full day when a later file holds only part of it', () => {
    const earlier = [{ date: '2026-12-09', steps: 8400, floors: 9 }]
    const laterButCutOff = [{ date: '2026-12-09', steps: 2100, distanceKm: 1.4 }]
    expect(mergeDays(earlier, laterButCutOff)).toEqual([{ date: '2026-12-09', steps: 8400, floors: 9, distanceKm: 1.4 }])
  })

  it('moves today up as more steps are saved', () => {
    expect(mergeDays([{ date: '2026-12-16', steps: 900 }], [{ date: '2026-12-16', steps: 5321 }])[0].steps).toBe(5321)
  })
})

describe('places', () => {
  it('reads positions with a decimal point or comma', () => {
    const parsed = parsePlaces('2026-12-16T08:30:00+01:00 | 38.7223 | -9.1393 | Lisbon\n2026-12-16T13:00:00+01:00 | 38,7405 | -9,1530 |', 'log')
    expect(parsed.problems).toEqual([])
    expect(parsed.points.map(p => [p.day, p.lat, p.lon, p.city])).toEqual([
      ['2026-12-16', 38.7223, -9.1393, 'Lisbon'],
      ['2026-12-16', 38.7405, -9.153, undefined],
    ])
  })

  it('reads a line as Save places writes it, with fields it does not use yet', () => {
    // Battery comes without a % sign, and an empty Focus or event leaves just its name.
    const parsed = parsePlaces('2026-12-18T16:44:24+00:00 | 38.72231 | -9.13931 | Lisbon | battery 81 | charger No | focus  | event ', 'log')
    expect(parsed.problems).toEqual([])
    expect(parsed.points).toHaveLength(1)
    expect(parsed.points[0]).toMatchObject({ day: '2026-12-18', city: 'Lisbon', battery: '81' })
  })

  it('reports lines without a usable position or date', () => {
    const parsed = parsePlaces('2026-12-16T08:30:00Z | | | \n16/12/2026 | 38.7 | -9.1\n2026-12-16T09:00:00Z | 0 | 0', 'log')
    expect(parsed.points).toEqual([])
    expect(parsed.problems).toHaveLength(2)
  })

  it('thins a detailed track but keeps real moves', () => {
    const at = (time: string, lon: number) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, 38.7] }, properties: { timestamp: time } })
    const track = {
      type: 'FeatureCollection',
      features: [at('2026-12-16T10:00:00Z', -9.1), at('2026-12-16T10:00:05Z', -9.1001), at('2026-12-16T10:03:00Z', -9.12), at('2026-12-16T10:20:00Z', -9.12)],
    }
    expect(parseTrack(JSON.stringify(track)).points).toHaveLength(3)
    expect(parseTrack('{"features": [').problems[0]).toContain('damaged')
  })
})

describe('Screen Time', () => {
  it('reads hours, minutes and seconds, and names with brackets', () => {
    const parsed = parseScreenTime('Safari (1h 35m)\nCalendar (59s)\nNotes (Work) (2h)', 'screentime-2026-12-15.txt')
    expect(parsed.problems).toEqual([])
    expect(parsed.screen).toEqual([
      { date: '2026-12-15', app: 'Safari', seconds: 5700 },
      { date: '2026-12-15', app: 'Calendar', seconds: 59 },
      { date: '2026-12-15', app: 'Notes (Work)', seconds: 7200 },
    ])
  })

  it('reports an unknown unit instead of guessing', () => {
    const parsed = parseScreenTime('Safari (3 xyz)', 'screentime-2026-12-15.txt')
    expect(parsed.screen).toEqual([])
    expect(parsed.problems).toHaveLength(1)
  })

  it('needs a date in the file name', () => {
    expect(parseScreenTime('Safari (1h)', 'screentime.txt').problems[0]).toContain('no date')
  })

  it('tidies names: invisible marks go, parts of iOS are left out, and the call screen counts as Phone', () => {
    const text = ['hour 9', '\u200eMessages (4m)', 'User Authentication (3s)', 'Phone (1m)', 'InCallService (2m)', 'CoreServicesUIAgent (1s)', 'hour 10', 'Messages (1m)'].join('\n')
    const parsed = parseScreenTime(text, 'screentime-2026-12-14.txt')
    expect(parsed.problems).toEqual([])
    expect(parsed.screen.map(r => [r.app, r.seconds, r.byHour?.[9], r.byHour?.[10]])).toEqual([['Messages', 300, 240, 60], ['Phone', 180, 180, 0]])
  })
})

it('recognises files by name', () => {
  const names = ['health-2026-12-16.txt', 'places-2026-12.txt', 'Location.txt', 'photos-2025', 'screentime-2026-12-15.txt', '2026-12-16.geojson', 'backup 2.json', 'holiday.jpg']
  expect(names.map(fileKind)).toEqual(['health', 'location', 'location', 'photos', 'screentime', 'track', 'backup', 'unknown'])
})

describe('photo places', () => {
  it('takes photos without a location as normal, but says so when none has one', () => {
    const some = parseFile('photos-2026-12-20.txt', '2026-12-13T15:20:00 | 48.2082 | 16.3738\n2026-12-13T16:00:00 |  | \n2026-12-14T09:00:00 | |')
    expect(some.points).toHaveLength(1)
    expect(some.problems).toEqual([])
    expect(parseFile('photos-2026-12-20.txt', '2026-12-13T16:00:00 |  | \n2026-12-14T09:00:00 |  | ').problems[0]).toMatch(/^None of the 2 photos here has a location\. If that cannot be right/)
    expect(parseFile('photos-from-2026-12-14.txt', '2026-12-14T09:00:00 |  | ').problems[0]).toMatch(/^The only photo here has no location\./)
    // A saved place always has a position, so there an empty one is still a problem.
    expect(parseFile('places-2026-12.txt', '2026-12-13T16:00:00 |  | ').problems).toHaveLength(1)
  })
})
