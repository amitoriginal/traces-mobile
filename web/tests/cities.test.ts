import { describe, expect, it } from 'vitest'
import { addDays } from '../src/data/dates'
import { makePoint } from '../src/data/parse'
import type { PointSource } from '../src/data/types'
import { findAreas } from '../src/stats/areas'
import { homeOf, isEveryday, journeysBetween, mainCities, minutesByKind, minutesPer, partsOf, partsWithin, photosOn, savesOf, startOf, stretchesOf, tripsOf, typicalDay, usualJourney, weekendCity, weeksOf, wholeDays, type Save } from '../src/stats/cities'
import { period } from '../src/stats/daily'
import { findSpots } from '../src/stats/spots'

/** Two made-up cities: a flat and an office in one, a house in the other, and a station halfway. */
const PLACES = { flat: [47.37, 8.54, 'Zurich'], office: [47.39, 8.51, 'Zurich'], house: [46.2, 6.15, 'Geneva'], station: [46.95, 7.44, 'Bern'], hotel: [48.2, 16.37, 'Vienna'], beach: [43.7, 7.27, 'Nice'] } as const
type Place = keyof typeof PLACES
const at = (time: string, place: Place, source: PointSource = 'log') => makePoint(`${time}:00`, time.slice(0, 10), PLACES[place][0], PLACES[place][1], source, PLACES[place][2])

function read(points: ReturnType<typeof at>[]) {
  const { areas, areaOfDay, areaOfSave } = findAreas(points, [])
  const { spots, spotOf } = findSpots(points, [])
  const id = (city: string) => areas.find(a => a.name === city)!.id
  return { areas, areaOfDay, spots, id, saves: savesOf(points, areaOfSave, spotOf) }
}
const clock = (save: Save) => `${save.day} ${String(Math.floor((save.at % 1440) / 60)).padStart(2, '0')}:${String(save.at % 60).padStart(2, '0')}`

// 2026-12-07 is a Monday.
const WEEK = [
  at('2026-12-07T08:00', 'flat'), at('2026-12-07T09:30', 'office'), at('2026-12-07T18:00', 'office'), at('2026-12-07T22:00', 'flat'),
  at('2026-12-08T08:00', 'flat'), at('2026-12-08T22:00', 'flat'), at('2026-12-09T13:00', 'office'), at('2026-12-09T22:00', 'flat'),
  at('2026-12-10T08:00', 'flat'), at('2026-12-10T22:00', 'flat'),
  at('2026-12-11T08:00', 'flat'), at('2026-12-11T18:15', 'office'), at('2026-12-11T19:30', 'station'), at('2026-12-11T21:20', 'house'),
  at('2026-12-12T09:00', 'house'), at('2026-12-12T22:00', 'house'), at('2026-12-13T13:00', 'house'), at('2026-12-13T17:00', 'house'), at('2026-12-13T20:10', 'flat'),
]

describe('what is known between saves', () => {
  it('counts the time between two saves at the same place', () => {
    const { saves, id } = read([at('2026-12-07T08:00', 'flat'), at('2026-12-07T12:00', 'office'), at('2026-12-07T22:00', 'flat')])
    expect(stretchesOf(saves, 'area')).toEqual([{ from: startOf('2026-12-07') + 480, to: startOf('2026-12-07') + 1320, place: id('Zurich') }])
    expect(stretchesOf(saves, 'spot').filter(s => s.place === undefined)).toHaveLength(2)
  })

  it('claims nothing over a long gap', () => {
    const { saves } = read([at('2026-12-07T08:00', 'flat'), at('2026-12-09T08:00', 'flat')])
    const known = stretchesOf(saves, 'area')
    expect(known).toHaveLength(2)
    expect(known.every(s => s.from === s.to)).toBe(true)
  })

  it('trusts photos only on days without a save', () => {
    const { saves, id } = read([at('2026-12-07T08:00', 'flat'), at('2026-12-07T10:00', 'hotel', 'photo'), at('2026-12-07T12:00', 'flat'), at('2026-12-09T12:00', 'hotel', 'photo')])
    expect(saves.map(s => [s.day, s.area])).toEqual([['2026-12-07', id('Zurich')], ['2026-12-07', id('Zurich')], ['2026-12-09', id('Vienna')]])
  })

  it('puts saves in order, whatever file they came from', () => {
    const { saves } = read([...WEEK].reverse())
    expect(saves.map(s => s.at)).toEqual(saves.map(s => s.at).sort((a, b) => a - b))
  })
})

describe('journeys between two cities', () => {
  it('run from the last save in one city to the first in the other', () => {
    const { saves, id } = read(WEEK)
    const found = journeysBetween(saves, id('Zurich'), id('Geneva'))
    expect(found.map(j => [clock(j.left), clock(j.arrived), j.minutes])).toEqual([
      ['2026-12-11 18:15', '2026-12-11 21:20', 185],
      ['2026-12-13 17:00', '2026-12-13 20:10', 190],
    ])
    expect(found.map(j => j.to)).toEqual([id('Geneva'), id('Zurich')])
  })

  it('are not made up when someone was away for days in between', () => {
    const { saves, id } = read([at('2026-12-07T08:00', 'flat'), at('2026-12-07T20:00', 'hotel'), at('2026-12-08T20:00', 'hotel'), at('2026-12-09T09:00', 'house')])
    expect(journeysBetween(saves, id('Zurich'), id('Geneva'))).toEqual([])
  })

  it('do not count a night in a third city as time on the way', () => {
    const { saves, id } = read([
      at('2026-12-11T08:00', 'flat'), at('2026-12-11T17:00', 'flat'), at('2026-12-11T20:00', 'hotel'), at('2026-12-12T07:00', 'hotel'), at('2026-12-12T10:00', 'house'), at('2026-12-12T22:00', 'house'),
    ])
    const found = journeysBetween(saves, id('Zurich'), id('Geneva'))
    expect(found).toEqual([])
    const told = partsOf(stretchesOf(saves, 'area'), found, { home: id('Geneva'), city: id('Zurich'), third: id('Vienna') })
    expect(told.map(p => [p.where, (p.to - p.from) / 60])).toEqual([['city', 9], ['way', 3], ['third', 11], ['way', 3], ['home', 12]])
  })

  it('still count when someone only changes trains in a third city', () => {
    const { saves, id } = read([at('2026-12-11T17:00', 'flat'), at('2026-12-11T18:30', 'station'), at('2026-12-11T20:00', 'station'), at('2026-12-11T22:00', 'house')])
    const found = journeysBetween(saves, id('Zurich'), id('Geneva'))
    expect(found.map(j => j.minutes)).toEqual([300])
    expect(partsOf(stretchesOf(saves, 'area'), found, { home: id('Geneva'), city: id('Zurich'), third: id('Bern') }).map(p => p.where)).toEqual(['city', 'way', 'home'])
  })

  it('take the real time, also when the clock changes on the way', () => {
    // The phone's clock went back from 3:00 to 2:00 that night.
    const { saves, id } = read([
      { ...at('2026-10-25T01:00', 'flat'), time: '2026-10-25T01:00:00+02:00' },
      { ...at('2026-10-25T05:00', 'house'), time: '2026-10-25T05:00:00+01:00' },
    ])
    expect(journeysBetween(saves, id('Zurich'), id('Geneva'))[0].minutes).toBe(300)
  })

  it('have a usual weekday and time', () => {
    const { saves, id } = read(Array.from({ length: 4 }, (_, w) => WEEK.map(p => {
      const day = addDays(p.day, w * 7)
      return makePoint(`${day}${p.time.slice(10)}`, day, p.lat, p.lon, 'log', p.city)
    })).flat())
    const home = journeysBetween(saves, id('Zurich'), id('Geneva')).filter(j => j.to === id('Geneva'))
    expect(home).toHaveLength(4)
    expect(usualJourney(home)).toEqual({ weekday: 4, share: 1, left: 18 * 60 + 15, minutes: 185 })
    // One or two journeys say nothing about a habit.
    expect(usualJourney(home.slice(0, 2))).toBeUndefined()
  })
})

describe('a week in colors', () => {
  const { saves, id } = read(WEEK)
  const journeys = journeysBetween(saves, id('Zurich'), id('Geneva'))
  const parts = partsOf(stretchesOf(saves, 'area'), journeys, { home: id('Geneva'), city: id('Zurich') })

  it('tells home, the other city and the way between them apart', () => {
    const friday = partsWithin(parts, startOf('2026-12-11'), startOf('2026-12-12'))
    // The stop at the station belongs to the journey.
    expect(friday).toEqual([{ from: 0, to: 1095, where: 'city', place: id('Zurich') }, { from: 1095, to: 1280, where: 'way' }, { from: 1280, to: 1440, where: 'home', place: id('Geneva') }])
    expect(minutesPer(friday)).toEqual({ home: 160, city: 1095, third: 0, way: 185, elsewhere: 0 })
  })

  it('does not carry a journey that ends at midnight into the next day', () => {
    const { saves, id } = read([at('2026-12-07T20:00', 'flat'), at('2026-12-08T00:00', 'house'), at('2026-12-08T08:00', 'house')])
    const told = partsOf(stretchesOf(saves, 'area'), [], { home: id('Geneva'), city: id('Zurich') })
    expect(partsWithin(told, startOf('2026-12-08'), startOf('2026-12-09')).map(p => [p.where, p.from, p.to])).toEqual([['home', 0, 480]])
  })

  it('gives a third city its own part, and calls any other one elsewhere', () => {
    const trips = read([
      at('2026-12-07T08:00', 'flat'), at('2026-12-07T20:00', 'hotel'), at('2026-12-08T09:00', 'hotel'), at('2026-12-08T18:00', 'beach'), at('2026-12-09T09:00', 'beach'),
    ])
    const told = partsOf(stretchesOf(trips.saves, 'area'), [], { home: 'nowhere', city: trips.id('Zurich'), third: trips.id('Vienna') })
    expect(told.map(p => [p.where, p.place])).toEqual([['city', trips.id('Zurich')], ['way', undefined], ['third', trips.id('Vienna')], ['way', undefined], ['elsewhere', trips.id('Nice')]])
  })

  it('starts weeks on Monday and shows the newest first', () => {
    expect(weeksOf(period(30, '2026-12-13', '2026-12-07'), saves)).toEqual(['2026-12-07'])
    expect(weeksOf(period(30, '2026-12-13', '2026-11-30'), read([at('2026-11-30T08:00', 'flat'), ...WEEK]).saves)).toEqual(['2026-12-07', '2026-11-30'])
    expect(weeksOf(period(30, '2026-12-13', '2026-12-07'), [])).toEqual([])
  })

  it('is not led astray by a photo from the future, or by saves before the period', () => {
    const { saves: odd } = read([...WEEK, at('2031-05-01T12:00', 'hotel', 'photo')])
    expect(weeksOf(period(30, '2026-12-13', '2026-12-07'), odd)).toEqual(['2026-12-07'])
    expect(weeksOf(period(30, '2027-06-30', '2026-12-07'), saves)).toEqual([])
  })
})

describe('comparing two cities', () => {
  const { saves, areas, areaOfDay, id } = read(WEEK)
  const journeys = journeysBetween(saves, id('Zurich'), id('Geneva'))

  it('leaves out days with a journey, because they belong to both', () => {
    const cities = { home: id('Geneva'), city: id('Zurich') }
    expect(wholeDays(areaOfDay, saves, journeys, cities, id('Zurich'), '2026-12-07', '2026-12-13')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'])
    expect(wholeDays(areaOfDay, saves, journeys, cities, id('Geneva'), '2026-12-07', '2026-12-13')).toEqual(['2026-12-12'])
  })

  it('leaves out a day that ends in any other place', () => {
    const trip = read([...WEEK.slice(0, 9), at('2026-12-10T13:00', 'office'), at('2026-12-10T22:00', 'beach')])
    const cities = { home: 'nowhere', city: trip.id('Zurich') }
    expect(trip.areaOfDay.get('2026-12-10')).toBe(trip.id('Zurich'))
    expect(wholeDays(trip.areaOfDay, trip.saves, [], cities, trip.id('Zurich'), '2026-12-07', '2026-12-10')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09'])
  })

  it('counts a day without photos as zero only where photos were loaded', () => {
    const photos = [at('2026-12-08T10:00', 'flat', 'photo'), at('2026-12-08T11:00', 'flat', 'photo'), at('2026-12-10T10:00', 'flat', 'photo')]
    const days = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']
    expect(photosOn(days, [...WEEK, ...photos]).map(d => d.value)).toEqual([2, 0, 1])
    expect(photosOn(days, WEEK)).toEqual([])
  })

  it('leaves out the day of a trip to a third city too', () => {
    const trip = read([...WEEK, at('2026-12-10T12:00', 'hotel')])
    const cities = { home: trip.id('Geneva'), city: trip.id('Zurich'), third: trip.id('Vienna') }
    expect(wholeDays(trip.areaOfDay, trip.saves, [], cities, trip.id('Zurich'), '2026-12-07', '2026-12-10')).toEqual(['2026-12-07', '2026-12-08', '2026-12-09'])
    // A stop in a small town nearby changes nothing.
    const town = read([...WEEK, at('2026-12-10T12:00', 'station')])
    expect(wholeDays(town.areaOfDay, town.saves, [], { home: town.id('Geneva'), city: town.id('Zurich') }, town.id('Zurich'), '2026-12-07', '2026-12-10')).toHaveLength(4)
  })

  it('takes the city with the most days as home until someone chooses', () => {
    expect(homeOf(areas)?.name).toBe('Zurich')
    expect(homeOf(areas, { lat: 46.25, lon: 6.1 })?.name).toBe('Geneva')
    // Chosen before other files were loaded, and not among the places any more.
    expect(homeOf(areas, { lat: 10, lon: 10 })?.name).toBe('Zurich')
    expect(homeOf([])).toBeUndefined()
  })

  it('finds the other city by its days, and not by a stop on the way', () => {
    const { city, third } = mainCities(areas, areaOfDay, homeOf(areas, { lat: 46.2, lon: 6.15 })!, '2026-12-13')
    expect([city?.name, third]).toEqual(['Zurich', undefined])
  })

  it('keeps the two main cities during a long stay in a third one', () => {
    const weeks = Array.from({ length: 20 }, (_, i) => addDays('2026-07-06', i * 7)).flatMap(monday => WEEK.map(p => {
      const day = addDays(monday, (Date.parse(p.day) - Date.parse('2026-12-07')) / 86_400_000)
      return makePoint(`${day}${p.time.slice(10)}`, day, p.lat, p.lon, 'log', p.city)
    }))
    const away = Array.from({ length: 18 }, (_, i) => addDays('2026-11-23', i)).flatMap(day => [at(`${day}T09:00`, 'hotel'), at(`${day}T22:00`, 'hotel')])
    const year = read([...weeks, ...away, at('2026-12-12T12:00', 'beach')])
    const { city, third } = mainCities(year.areas, year.areaOfDay, year.areas.find(a => a.name === 'Geneva')!, '2026-12-13')
    expect([city?.name, third?.name]).toEqual(['Zurich', 'Vienna'])
  })

  it('notices that weekends and one city are the same days', () => {
    const days = new Map(Array.from({ length: 28 }, (_, i) => [addDays('2026-11-02', i), i % 7 >= 5 ? 'a' : 'b'] as const))
    expect(weekendCity(days, 'a', 'b')).toBe('a')
    expect(weekendCity(days, 'b', 'a')).toBe('a')
    expect(weekendCity(new Map([...days].map(([day], i) => [day, i % 2 ? 'a' : 'b'])), 'a', 'b')).toBeUndefined()
    // Every second weekend is not "most weekends", although all weekdays fit.
    expect(weekendCity(new Map([...days].map(([day, city], i) => [day, city === 'a' && i % 14 < 7 ? 'b' : city])), 'a', 'b')).toBeUndefined()
  })
})

describe('a typical day', () => {
  const office = Array.from({ length: 5 }, (_, i) => {
    const day = addDays('2026-12-07', i)
    return [at(`${day}T08:00`, 'flat'), at(`${day}T09:00`, 'office'), at(`${day}T18:00`, 'office'), at(`${day}T19:00`, 'flat'), at(`${day}T23:00`, 'flat')]
  }).flat()

  it('names the place where at least half of the days are spent', () => {
    const { saves, id, spots } = read(office)
    const told = typicalDay(saves, id('Zurich'), '2026-12-07', '2026-12-11').map(p => [p.from / 60, p.to / 60, p.spot && (spots.get(p.spot)!.lat > 47.38 ? 'office' : 'flat')])
    expect(told).toEqual([[0, 8, 'flat'], [8, 9, undefined], [9, 18, 'office'], [18, 19, undefined], [19, 23, 'flat'], [23, 24, 'flat']].reduce<unknown[]>((all, part) => {
      const last = all.at(-1) as [number, number, string | undefined] | undefined
      if (last && last[2] === part[2]) last[1] = part[1] as number
      else all.push(part)
      return all
    }, []))
  })

  it('says nothing about a city with only a day or two', () => {
    const { saves, id } = read(office.slice(0, 10))
    expect(typicalDay(saves, id('Zurich'), '2026-12-07', '2026-12-11')).toEqual([{ from: 0, to: 1440, spot: undefined }])
  })
})

describe('trips', () => {
  const days = (rows: [string, string][]) => new Map(rows)

  it('are days in a row away from both main cities, and a day without saves ends one', () => {
    const areaOfDay = days([['2026-11-10', 'Zurich'], ['2026-11-11', 'Vienna'], ['2026-11-12', 'Vienna'], ['2026-11-13', 'Nice'], ['2026-11-14', 'Geneva'], ['2026-11-16', 'Vienna'], ['2026-11-18', 'Vienna']])
    expect(tripsOf(areaOfDay, () => new Set(['Zurich', 'Geneva']), [])).toEqual([
      { from: '2026-11-11', to: '2026-11-13' },
      { from: '2026-11-16', to: '2026-11-16' },
      { from: '2026-11-18', to: '2026-11-18' },
    ])
  })

  it('take the name kept with one of their days, the oldest when two trips grew into one', () => {
    const areaOfDay = days([['2026-11-11', 'Vienna'], ['2026-11-12', 'Vienna'], ['2026-11-13', 'Vienna']])
    const names = [{ day: '2026-11-13', name: 'Second' }, { day: '2026-11-11', name: 'First' }]
    expect(tripsOf(areaOfDay, () => new Set(['Zurich']), names)).toEqual([{ from: '2026-11-11', to: '2026-11-13', name: 'First' }])
  })

  it('include a second city that is rarely visited, below a tenth of the days', () => {
    const areaOfDay = new Map(Array.from({ length: 100 }, (_, i) => [addDays('2026-09-01', i), i % 30 < 3 && i < 90 ? 'Vienna' : 'Zurich'] as [string, string]))
    const last = addDays('2026-09-01', 99)
    expect(isEveryday(areaOfDay, 'Vienna', last)).toBe(false)
    areaOfDay.set(addDays('2026-09-01', 3), 'Vienna')
    expect(isEveryday(areaOfDay, 'Vienna', last)).toBe(true)
    // As many days in a row are a holiday, also in the first months, when they are a large share.
    expect(isEveryday(new Map([...areaOfDay].map(([day], i) => [day, i < 20 ? 'Vienna' : 'Zurich'])), 'Vienna', last)).toBe(false)
  })
})

describe('time at kinds of places', () => {
  it('counts only between two saves at a place of that kind, and within the chosen span', () => {
    const { saves, spots } = read(WEEK)
    const office = [...spots.values()].find(s => s.lat === PLACES.office[0])!.id
    const kindOf = (spot: string) => (spot === office ? 'work' as const : undefined)
    const monday = startOf('2026-12-07')
    // Monday from 9:30 to 18:00 is the only time between two saves at the office. Wednesday and Friday have one each.
    expect(minutesByKind(stretchesOf(saves, 'spot'), kindOf, monday, startOf('2026-12-14'))).toEqual(new Map([['work', 510]]))
    expect(minutesByKind(stretchesOf(saves, 'spot'), kindOf, monday + 600, monday + 660)).toEqual(new Map([['work', 60]]))
  })
})

describe('photos among saves', () => {
  const evening = (source: PointSource) => at('2026-12-07T22:00', 'flat', source)
  const morning = (place: Place, source: PointSource) => at('2026-12-08T09:00', place, source)
  const spent = (...points: ReturnType<typeof at>[]) => stretchesOf(read(points).saves, 'area').reduce((sum, s) => sum + (s.place ? s.to - s.from : 0), 0)
  const kinds: [PointSource, PointSource][] = [['log', 'log'], ['photo', 'log'], ['log', 'photo'], ['photo', 'photo']]

  it('say that a night was spent where both the evening and the morning were', () => {
    expect(kinds.map(([before, after]) => spent(evening(before), morning('office', after)))).toEqual([660, 660, 660, 660])
  })

  it('never say how long a journey took, whichever end they are at', () => {
    const journeys = kinds.map(([before, after]) => {
      const { saves, id } = read([evening(before), morning('house', after)])
      return [journeysBetween(saves, id('Zurich'), id('Geneva')).length, stretchesOf(saves, 'area').filter(s => s.place === undefined).length]
    })
    expect(journeys).toEqual([[1, 1], [0, 0], [0, 0], [0, 0]])
  })
})

it('counts no day as whole that has a save in another of the cities, and lets a short trip to a town pass', () => {
  const day = (place: Place, noon: Place) => {
    const { saves, id, areaOfDay } = read([
      ...['08:00', '10:00', '18:00', '22:00'].map(time => at(`2026-12-08T${time}`, place)), at('2026-12-08T13:00', noon),
      // So that all four are known.
      at('2026-12-01T12:00', 'flat'), at('2026-12-02T12:00', 'house'), at('2026-12-03T12:00', 'hotel'), at('2026-12-04T12:00', 'station'),
    ])
    const cities = { home: id('Zurich'), city: id('Geneva'), third: id('Vienna') }
    return wholeDays(areaOfDay, saves, [], cities, id(PLACES[place][2]), '2026-12-08', '2026-12-08').length
  }
  expect([day('house', 'station'), day('house', 'flat'), day('house', 'hotel'), day('flat', 'house'), day('hotel', 'house')]).toEqual([1, 0, 0, 0, 0])
})

it('calls a weekday the usual one for a journey only when it was more often than any other', () => {
  const leaves = (...days: string[]) => usualJourney(days.map(day => ({ to: 'b', minutes: 180, left: { at: startOf(day) + 1080, moment: 0, day, area: 'a', spot: 'x' }, arrived: { at: startOf(day) + 1260, moment: 0, day, area: 'b', spot: 'y' } })))?.weekday
  expect(leaves('2026-12-04', '2026-12-11', '2026-12-07')).toBe(4)
  expect(leaves('2026-12-04', '2026-12-11', '2026-12-07', '2026-12-14')).toBeUndefined()
  expect(leaves('2026-12-04', '2026-12-07', '2026-12-09')).toBeUndefined()
})
