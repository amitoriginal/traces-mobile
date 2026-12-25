import { randomFrom } from '../stats/daily'
import { addDays, DAY_MINUTES, daysBetween, isWeekend, toDayKey, weekday, weekStart } from './dates'
import { makePoint } from './parse'
import type { CalendarEvent, Dataset, DayKey, DayNote, DayRecord, PlaceKind, PlacePoint, ScreenRecord } from './types'

/** The made-up person works in one city and spends the weekends at home in another, with a longer trip now and then. */
const HOME = { city: 'Porto', lat: 41.1496, lon: -8.611 }
const WORK = { city: 'Lisbon', lat: 38.7223, lon: -9.1393 }
/** Where the train between them stops on the way. */
const HALFWAY = { city: 'Coimbra', lat: 40.2033, lon: -8.4103 }
const TRIPS = [
  { city: 'Madrid', lat: 40.4168, lon: -3.7038, startsAgo: 35, days: 4 },
  { city: 'Lagos', lat: 37.1028, lon: -8.6742, startsAgo: 71, days: 5 },
  { city: 'Paris', lat: 48.8566, lon: 2.3522, startsAgo: 139, days: 9 },
  { city: 'Madrid', lat: 40.4168, lon: -3.7038, startsAgo: 199, days: 5 },
  { city: 'Madrid', lat: 40.4168, lon: -3.7038, startsAgo: 283, days: 6 },
  // A year ago, so "On this day" has something to tell on any date.
  { city: 'Seville', lat: 37.3891, lon: -5.9845, startsAgo: 367, days: 5 },
]
type City = typeof HOME
/** Everyday places, as offsets in degrees from the middle of their city. */
const SPOTS = {
  Flat: [WORK, 0, 0], Work: [WORK, 0.0182, -0.0137], Gym: [WORK, -0.0105, 0.0061], Park: [WORK, 0.0074, 0.0163],
  Home: [HOME, 0, 0], Market: [HOME, 0.0061, 0.0048], Café: [HOME, -0.0047, 0.0102], Riverside: [HOME, -0.0098, -0.0121],
} as const
type SpotName = keyof typeof SPOTS
/** What the made-up person said these places are, when naming them. */
const KINDS: Partial<Record<SpotName, PlaceKind>> = { Flat: 'home', Home: 'home', Work: 'work', Gym: 'sport', 'Café': 'friends' }
const HOURS = [8, 10.5, 13, 16, 19, 22]
/** Where the saves at those hours are made. */
const AT_HOME: SpotName[] = ['Home', 'Market', 'Café', 'Riverside', 'Home', 'Home']
const WORKING_FROM_HOME: SpotName[] = ['Home', 'Home', 'Café', 'Home', 'Riverside', 'Home']
const WEEKEND_AT_WORK: SpotName[] = ['Flat', 'Gym', 'Park', 'Park', 'Flat', 'Flat']
const WEATHER = ['Sunny', 'Cloudy', 'Light rain', 'Windy']
const MEETINGS: [string, number, number][] = [['Team check-in', 570, 30], ['Project review', 660, 60], ['Lunch with Ana', 780, 60], ['Planning', 900, 45], ['Dentist', 1020, 40]]
/** How much of a day's screen time falls in each hour from 7:00 on. */
const HOUR_WEIGHTS = [2, 4, 2, 2, 2, 4, 5, 2, 2, 2, 3, 4, 5, 7, 8, 6, 2]
/** App, usual minutes on a weekday, and how much that changes at weekends. */
const APPS: [string, number, number][] = [
  ['Messages', 34, 1.1], ['Safari', 41, 1], ['YouTube', 38, 1.7], ['Instagram', 29, 1.4],
  ['Music', 12, 0.9], ['Maps', 8, 1.5], ['Mail', 17, 0.3], ['Podcasts', 14, 0.8], ['Photos', 6, 1.8],
]

/** Picked so that the newest weeks show what is worth seeing: a normal one, a long weekend, a late return and a weekend at work. */
const SEED = 1892

interface Ride { to: City; from: number; until: number }

/**
 * When the person travels in a week, which is counted backwards from the newest one, so the example looks alike on any
 * date. Days count from that week's Monday, so 7 is the next one.
 */
function ridesOf(weeksAgo: number) {
  const random = randomFrom(weeksAgo + SEED)
  const pick = random()
  // A few weekends are spent at work, and a few start a day early.
  if (pick < 0.08) return undefined
  const leaves = pick < 0.3 ? 3 : 4
  const back = random()
  const returns = back < 0.55 ? 6 : back < 0.85 ? 7 : 8
  const ride = (start: number) => ({ from: Math.round(start), until: Math.round(start + 178 + random() ** 3 * 110) })
  return { leaves, home: ride(1080 + random() * 75), returns, work: ride(returns === 6 ? 1050 + random() * 110 : 355 + random() * 35) }
}

/** The ride on a day, if there is one, and the city where the day starts. */
function travel(day: DayKey, newest: DayKey): { starts: City; ride?: Ride } {
  const today = weekday(day)
  const weeksAgo = daysBetween(weekStart(day), weekStart(newest)) / 7
  const [last, now] = [ridesOf(weeksAgo + 1), ridesOf(weeksAgo)]
  if (last && today + 7 <= last.returns) return today + 7 === last.returns ? { starts: HOME, ride: { to: WORK, ...last.work } } : { starts: HOME }
  if (!now || today < now.leaves) return { starts: WORK }
  if (today === now.leaves) return { starts: WORK, ride: { to: HOME, ...now.home } }
  return today === now.returns ? { starts: HOME, ride: { to: WORK, ...now.work } } : { starts: HOME }
}

/** Made-up data for a made-up person, so the dashboard can be explored before any real file is loaded. */
export function makeSample(today: DayKey = toDayKey(new Date()), length = 420): Dataset {
  const random = randomFrom(7)
  // Nights have their own chance, so adding them left every other made-up number as it was.
  const nights = randomFrom(23)
  const wobble = (spread: number) => (random() + random() + random() - 1.5) * spread
  const days: DayRecord[] = []
  const points: PlacePoint[] = []
  const screen: ScreenRecord[] = []
  const events: CalendarEvent[] = []

  for (let ago = length; ago >= 0; ago--) {
    const date = addDays(today, -ago)
    const isToday = ago === 0
    const trip = TRIPS.find(t => ago <= t.startsAgo && ago > t.startsAgo - t.days)
    const { starts, ride } = trip ? { starts: trip, ride: undefined } : travel(date, today)
    const weekend = isWeekend(date)
    const season = Math.sin(((Number(date.slice(5, 7)) - 3) / 12) * 2 * Math.PI)
    const restless = wobble(1)

    const fullDay = Math.max(700, (weekend ? 7500 : 6000) + season * 900 + (trip ? 4700 : ride ? -700 : starts === HOME ? 900 : 0) + wobble(3600) - restless * 900)
    const steps = fullDay * (isToday ? 0.55 : 1)
    const floors = (trip ? 15 : 8) * (isToday ? 0.55 : 1) + wobble(7)
    const stepMetres = 0.71 + wobble(0.04)
    // A few days stay empty, as they would if a save was missed.
    if (ago % 97 !== 5) {
      days.push({ date, steps: Math.round(steps), distanceKm: Math.round(steps * stepMetres) / 1000, floors: Math.max(0, Math.round(floors)), ...(isToday ? { inProgress: true as const } : {}) })
    }

    const screenFactor = Math.max(0.45, 1 + restless * 0.35 + wobble(0.5))
    for (const [app, minutes, weekendFactor] of APPS) {
      const seconds = Math.round(minutes * 60 * (weekend ? weekendFactor : 1) * screenFactor * (0.7 + random() * 0.6))
      const weights = HOUR_WEIGHTS.map(w => w * random())
      const total = weights.reduce((sum, w) => sum + w, 0)
      const byHour = Array.from({ length: 24 }, (_, h) => Math.round((seconds * (weights[h - 7] ?? 0)) / total))
      if (!isToday && seconds > 30) screen.push({ date, app, seconds, byHour })
    }

    const clock = (m: number) => `${date}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}:00Z`
    const save = (minute: number, city: City, [dLat, dLon]: readonly [number, number], near = 0.0004) => {
      const point = makePoint(clock(minute), date, city.lat + dLat + wobble(near), city.lon + dLon + wobble(near), 'log', city.city)
      points.push(point)
      return point
    }
    const saveAt = (minute: number, spot: SpotName) => save(minute, SPOTS[spot][0], [SPOTS[spot][1], SPOTS[spot][2]])
    const lastMinute = isToday ? 16 * 60 : 24 * 60
    const inOffice = !trip && !weekend && starts === WORK
    const officeHours = { from: 535 + random() * 25, to: ride ? ride.from - 25 : 1060 + random() * 50 }
    const gym = random() < 0.4

    HOURS.forEach((hour, i) => {
      const minute = hour * 60
      if (minute > lastMinute) return
      let point: PlacePoint
      if (trip) point = save(minute, trip, [wobble(0.05), wobble(0.06)], 0.003)
      else if (ride && minute > ride.from && minute < ride.until) {
        // Around the middle of the ride the train stands in a station. Elsewhere the phone has no reception.
        if (Math.abs((minute - ride.from) / (ride.until - ride.from) - 0.5) < 0.3) save(minute, HALFWAY, [0, 0])
        return
      } else {
        const arrived = ride && minute >= ride.until
        const city = arrived ? ride.to : starts
        const spots = city === HOME ? (weekend ? AT_HOME : WORKING_FROM_HOME) : weekend ? WEEKEND_AT_WORK : undefined
        const spot = arrived && minute - ride.until < 150 ? (city === HOME ? 'Home' : 'Flat') : spots ? spots[i]! : minute > officeHours.from && minute < officeHours.to ? 'Work' : gym && i === 4 ? 'Gym' : 'Flat'
        point = saveAt(minute, spot)
      }
      if (i === 2) points[points.length - 1] = point = { ...point, weather: `${Math.round(15 + season * 8 + wobble(5))}°C ${WEATHER[Math.floor(random() * WEATHER.length)]}` }
      const photos = trip ? Math.floor(random() * 4) : weekend && i === 2 ? Math.floor(random() * 3) : 0
      for (let n = 0; n < photos; n++) points.push(makePoint(clock(minute + 10 + n * 9), date, point.lat + wobble(0.001), point.lon + wobble(0.001), 'photo', trip?.city ?? starts.city))
    })
    // The shortcut also runs when the person arrives somewhere or leaves, which makes these times exact.
    const moves: [number, SpotName][] = inOffice
      ? [[officeHours.from - 32, 'Flat'], [officeHours.from, 'Work'], ...(ride ? [] : [[officeHours.to, 'Work'], [officeHours.to + 34 + (gym ? 75 : 0), 'Flat']] as [number, SpotName][])]
      : []
    if (ride) moves.push([ride.from, ride.to === HOME ? (inOffice ? 'Work' : 'Flat') : 'Home'], [ride.until, ride.to === HOME ? 'Home' : 'Flat'])
    for (const [minute, spot] of moves) if (minute <= lastMinute) saveAt(minute, spot)

    // Other shortcuts say when the person goes to sleep and gets up, and when the phone connects to the car.
    const [late, early] = [nights(), nights()]
    const happened = (minute: number, event: string, city: City, [dLat, dLon]: readonly [number, number]) => {
      if (minute <= lastMinute) points.push({ ...makePoint(clock(minute), date, city.lat + dLat, city.lon + dLon, 'log', city.city), event })
    }
    const wakesIn = trip ?? starts
    const sleepsIn = trip ?? (ride && ride.until < DAY_MINUTES ? ride.to : starts)
    const usual = weekend ? 505 : 412
    happened(Math.round(ride && ride.from < 480 ? ride.from - 45 : usual + early * 55), 'wake up', wakesIn, [0, 0])
    if (!ride || ride.until < 1375) happened(Math.round(1378 + late * 55), 'sleep', sleepsIn, [0, 0])
    if (weekend && !trip && !ride && starts === HOME) {
      happened(925, 'Car connected', HOME, [SPOTS['Café'][1], SPOTS['Café'][2]])
      happened(948, 'Car disconnected', HOME, [SPOTS.Riverside[1], SPOTS.Riverside[2]])
    }

    if (!trip && !weekend) {
      for (const [title, from, minutes] of MEETINGS) {
        if (random() > 0.45) continue
        events.push({ key: `${date}-${title}`, day: date, start: clock(from), end: clock(from + minutes), title, allDay: false, savedAt: '' })
      }
    }
    if (trip && ago === trip.startsAgo) events.push({ key: `${date}-trip`, day: date, start: date, end: date, title: `Trip to ${trip.city}`, allDay: true, savedAt: '' })
  }
  const spotNames = Object.entries(SPOTS).map(([name, [city, dLat, dLon]]) => {
    const kind = KINDS[name as SpotName]
    return { id: name, lat: city.lat + dLat, lon: city.lon + dLon, name, ...(kind ? { kind } : {}) }
  })
  // One note, one marked day and one named trip, so every screen shows what they look like.
  // A weekday spent at home all day is a day off, so the made-up person marked the newest one as leave.
  let dayOff = addDays(today, -2)
  for (let ago = 2; ago < 70; ago++) {
    const day = addDays(today, -ago)
    const { starts, ride } = travel(day, today)
    if (!isWeekend(day) && starts === HOME && !ride) {
      dayOff = day
      break
    }
  }
  const dayNotes: DayNote[] = [
    { day: dayOff, mark: 'leave', note: 'A day off, for a long weekend at home.' },
    // The app opens on the newest finished day, so the note is on that one.
    { day: addDays(today, -1), note: 'Tried the new café by the market.' },
  ]
  const tripNames = [{ day: addDays(today, -TRIPS[0]!.startsAgo + 1), name: 'Madrid, the conference' }]
  return { isSample: true, days, points, screen, events, areaNames: [], spotNames, dayNotes, tripNames, home: HOME, savedAt: `${today}T16:00:00Z` }
}
