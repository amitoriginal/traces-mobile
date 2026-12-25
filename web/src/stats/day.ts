import { addDays, DAY_MINUTES, minutesOf } from '../data/dates'
import type { CalendarEvent, Dataset, DayKey, DayRecord, PlacePoint, ScreenRecord } from '../data/types'
import { distanceKm } from '../data/parse'
import { counted, formatDuration } from '../ui/format'
import { momentsOf } from './moments'
import type { Spot } from './spots'

/** A photo this far from the last save was taken somewhere else, also when both are a little off. */
const ELSEWHERE_KM = 0.5
/** Hours with less screen time than this stay out of the list, or it would be mostly noise. */
const BUSY_HOUR_SECONDS = 20 * 60
/** After this many minutes with little on the screen, or without a photo, a new row begins. One quiet hour doesn't end one. */
const PAUSE = 120

export interface Stop {
  spot: Spot
  /** Where it was saved that day, which can be some way from the spot's usual position. */
  lat: number
  lon: number
  from: number
  to: number
}

export type EntryKind = 'moment' | 'stop' | 'event' | 'photos' | 'screen'

/** One line in the day's story. */
export interface Entry {
  id: string
  kind: EntryKind
  minute: number
  until?: number
  title: string
  detail?: string
  spot?: Spot
  at?: { lat: number; lon: number }
  /** For a stretch of hours on screen: each of its busy hours. */
  hours?: Entry[]
}

export interface RoutePoint { minute: number; lat: number; lon: number; photo: boolean }

export interface DayStory {
  day: DayKey
  record?: DayRecord
  route: RoutePoint[]
  stops: Stop[]
  events: { title: string; from: number; to: number }[]
  allDay: string[]
  /** Times asleep, between the two moments when the phone was told so. */
  sleeps: { from: number; to: number }[]
  screenSeconds?: number
  /** Seconds on screen for each hour, when it was saved hour by hour. */
  hourly?: number[]
  topApps: { app: string; seconds: number }[]
  weather?: string
  photos: number
  entries: Entry[]
}

type DaySource = Pick<Dataset, 'days' | 'points' | 'screen' | 'events'>

/** Minutes since midnight, as the clock on the phone showed it. */
export const minuteOf = (p: PlacePoint) => minutesOf(p.time, p.source === 'track')

/** The last day an event covers. One that ends at midnight does not reach into the day that starts there. */
export function lastDayOf(e: CalendarEvent): DayKey {
  const endDay = e.end.slice(0, 10)
  return endDay > e.day && e.end.length > 10 && minutesOf(e.end) === 0 ? addDays(endDay, -1) : endDay
}

/** The part of an event that falls on this day. */
function eventTimes(e: CalendarEvent, day: DayKey) {
  const from = day === e.day ? minutesOf(e.start) : 0
  const to = day === e.end.slice(0, 10) ? minutesOf(e.end) : DAY_MINUTES
  return { title: e.title, from, to: Math.max(from, to) }
}

/** The time on screen from one full hour to another, with the two apps that were used most. */
function onScreen(records: ScreenRecord[], from: number, until: number): Entry {
  const used = records.map(r => ({ app: r.app, seconds: r.byHour!.slice(from / 60, until / 60).reduce((sum, s) => sum + s, 0) })).sort((a, b) => b.seconds - a.seconds)
  return {
    id: `screen-${from / 60}`, kind: 'screen', minute: from, until,
    title: `${formatDuration(used.reduce((sum, u) => sum + u.seconds, 0))} on screen`,
    detail: used.slice(0, 2).filter(u => u.seconds > 60).map(u => `${u.app}\u00a0${formatDuration(u.seconds)}`).join(', '),
  }
}


/**
 * Hours on screen that follow each other are told as one stretch, up to the next place, photo or moment, or to a longer
 * pause. Sixteen lines of them would bury everything else that happened. A stretch keeps its hours for someone who wants
 * to see them.
 */
function joinHours(entries: Entry[], records: ScreenRecord[]) {
  const told: Entry[] = []
  for (const entry of entries) {
    const last = told.at(-1)
    if (entry.kind !== 'screen' || last?.kind !== 'screen' || entry.minute - last.until! >= PAUSE) told.push(entry)
    else told[told.length - 1] = { ...onScreen(records, last.minute, entry.until!), hours: [...(last.hours ?? [last]), entry] }
  }
  return told
}

/** Everything known about one day, put in order. */
export function tellDay(data: DaySource, day: DayKey, spots: Map<string, Spot>, spotOf: Map<string, string>): DayStory {
  const points = data.points.filter(p => p.day === day).map(p => ({ ...p, minute: minuteOf(p), spot: spots.get(spotOf.get(p.key)!)! })).sort((a, b) => a.minute - b.minute)
  const screen = data.screen.filter(r => r.date === day).sort((a, b) => b.seconds - a.seconds)
  const dayEvents = data.events.filter(e => e.day <= day && day <= lastDayOf(e))
  const events = dayEvents.filter(e => !e.allDay).map(e => eventTimes(e, day)).sort((a, b) => a.from - b.from)
  const entries: Entry[] = []

  // Two saves at one place mean that the time between them was spent there, unless a photo says otherwise.
  const stops: Stop[] = []
  let left = false
  for (const p of points) {
    const last = stops.at(-1)
    if (p.source === 'photo') {
      if (last && distanceKm(last.lat, last.lon, p.lat, p.lon) > ELSEWHERE_KM) left = true
      continue
    }
    if (last && last.spot.id === p.spot.id && !left) last.to = p.minute
    else stops.push({ spot: p.spot, lat: p.lat, lon: p.lon, from: p.minute, to: p.minute })
    left = false
  }
  stops.forEach((s, i) => {
    const here = points.filter(p => p.source !== 'photo' && p.minute >= s.from && p.minute <= s.to)
    const weather = here.find(p => p.weather)?.weather
    const song = here.find(p => p.song)?.song
    const battery = here.find(p => p.battery)?.battery
    entries.push({
      id: `stop-${i}`, kind: 'stop', minute: s.from, until: s.to > s.from ? s.to : undefined,
      title: s.spot.name, spot: s.spot, at: { lat: s.lat, lon: s.lon },
      detail: [weather, song && `Playing ${song}`, battery && `Battery ${battery.replace(/%$/, '')}%`].filter(Boolean).join(' · ') || undefined,
    })
  })

  // Photos of a walk come from many places without a name, and a row for each would say the same words again and again.
  const groups: (Stop & { count: number; spots: Set<string> })[] = []
  let saved = false
  for (const p of points) {
    if (p.source !== 'photo') {
      saved = true
      continue
    }
    const last = groups.at(-1)
    const again = last && (last.spot.id === p.spot.id ? p.minute - last.to <= 60 : !saved && !last.spot.named && last.spot.name === p.spot.name && p.minute - last.to <= PAUSE)
    if (again) {
      [last.to, last.count] = [p.minute, last.count + 1]
      last.spots.add(p.spot.id)
    } else groups.push({ spot: p.spot, lat: p.lat, lon: p.lon, from: p.minute, to: p.minute, count: 1, spots: new Set([p.spot.id]) })
    saved = false
  }
  groups.forEach((g, i) => entries.push({
    id: `photos-${i}`, kind: 'photos', minute: g.from, until: g.to > g.from ? g.to : undefined,
    title: counted(g.count, 'photo'), detail: g.spots.size > 1 ? g.spot.name.replace(/^Place /, `${g.spots.size} places `) : g.spot.name, spot: g.spot, at: { lat: g.lat, lon: g.lon },
  }))

  events.forEach((e, i) => entries.push({ id: `event-${i}`, kind: 'event', minute: e.from, until: e.to > e.from ? e.to : undefined, title: e.title }))

  const { moments, sleeps } = momentsOf(data.points, day)
  moments.forEach((m, i) => entries.push({ id: `moment-${i}`, kind: 'moment', ...m, until: m.until !== undefined && m.until > m.minute ? m.until : undefined }))

  const withHours = screen.filter(r => r.byHour)
  const hourly = withHours.length ? Array.from({ length: 24 }, (_, h) => withHours.reduce((sum, r) => sum + r.byHour![h]!, 0)) : undefined
  hourly?.forEach((seconds, h) => {
    if (seconds >= BUSY_HOUR_SECONDS) entries.push(onScreen(withHours, h * 60, h * 60 + 60))
  })

  const order: EntryKind[] = ['moment', 'stop', 'event', 'photos', 'screen']
  return {
    day,
    record: data.days.find(d => d.date === day),
    route: points.map(p => ({ minute: p.minute, lat: p.lat, lon: p.lon, photo: p.source === 'photo' })),
    stops,
    events,
    allDay: dayEvents.filter(e => e.allDay).map(e => e.title),
    sleeps,
    screenSeconds: screen.length ? screen.reduce((sum, r) => sum + r.seconds, 0) : undefined,
    hourly,
    topApps: screen.slice(0, 5).map(r => ({ app: r.app, seconds: r.seconds })),
    weather: points.find(p => p.weather && p.minute >= 11 * 60)?.weather ?? points.find(p => p.weather)?.weather,
    photos: points.filter(p => p.source === 'photo').length,
    entries: joinHours(entries.sort((a, b) => a.minute - b.minute || order.indexOf(a.kind) - order.indexOf(b.kind)), withHours),
  }
}

/**
 * A stop that someone opened, after the day was read again. A new name can join its place with one nearby, and then that is
 * another place, so it is found by its time.
 */
export const sameStop = (stops: Stop[], { spot, from }: Stop) => stops.find(s => s.spot.id === spot.id) ?? stops.find(s => s.from <= from && from <= s.to)

/** Where the person was at a given minute: the last save before it. Nothing is guessed between saves. */
export const placeAt = (route: RoutePoint[], minute: number) => route.findLast(p => p.minute <= minute)

/** Where the person was last seen at that time, in words, for a day or a whole trip. */
export function lastSeen({ route, stops }: Pick<DayStory, 'route' | 'stops'>, minute: number, say: (minute: number) => string) {
  const saved = placeAt(route.filter(p => !p.photo), minute)
  const stop = stops.findLast(s => s.from <= minute)
  if (saved && stop) return `Last saved place: ${stop.spot.name}, at ${say(saved.minute)}`
  const photo = placeAt(route, minute)
  return photo ? `Last photo at ${say(photo.minute)}` : 'No place saved yet at this time'
}
