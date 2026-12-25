import { addDays, DAY_MINUTES, daysBetween, daysFrom, formatDay } from '../data/dates'
import { KIND_NAMES, MARK_NAMES } from '../data/entries'
import type { DayKey, DayMark, DayNote, DayRecord } from '../data/types'
import type { Model } from '../model'
import { formatCount } from '../ui/format'
import { areaList, type Area } from './areas'
import { lengthOf, savesOf, type Trip } from './cities'
import { lastDayOf, tellDay, type RoutePoint, type Stop } from './day'
import { specialsOf, type Special } from './special'
import type { Spot } from './spots'

/** One day as a line in the diary. */
export interface DiaryDay {
  day: DayKey
  record?: DayRecord
  /** The areas of the day and its named single places, each once, in the order they were reached. */
  areas: Area[]
  places: Spot[]
  photos: number
  note?: string
  mark?: DayMark
  /** Titles from the calendar. */
  events: string[]
  trip?: Trip
  /** What made it different from the days before, the most special first. */
  specials: Special[]
  /** Everything that can be searched, without capitals and accents. */
  search: string
}

/** A day as far as files and names tell, without what the person wrote about it. */
export type ToldDay = Omit<DiaryDay, 'note' | 'mark'>

/** Letters that are no other letter with an accent, though people who don't have them type one. */
const LETTERS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe', þ: 'th' }
/** Text as it is compared, so "cafe" finds "Café", "tromso" finds "Tromsø", and "anna's" finds the "Anna’s" that an iPhone writes. */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'").toLowerCase().replace(/[øłđðıßæœþ]/g, letter => LETTERS[letter]!)

/** Quotes, brackets and the dot after "12." or "Dez." belong to the text around a word. Letters keep their signs, and so do "€20" and "100%". */
const bare = (word: string) => word.replace(/^[^\p{L}\p{N}\p{Sc}#]+|[^\p{L}\p{N}\p{M}\p{Sc}%°]+$/gu, '')
/** Written in full and short, in the phone's language and in English, as the app is. */
const names = (days: DayKey[], options: Intl.DateTimeFormatOptions[]) => days.map(d => [...new Set(options.flatMap(o => [formatDay(d, o), new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' })]).map(name => bare(plain(name))))])
/** The names of the months and weekdays, made once, because a diary can hold thousands of days. */
const MONTHS = names(Array.from({ length: 12 }, (_, i) => `2024-${String(i + 1).padStart(2, '0')}-01`), [{ month: 'long' }, { month: 'short' }])
MONTHS[8]!.push('sept')
const MONDAY = '2024-01-01'
const WEEKDAYS = names(Array.from({ length: 7 }, (_, i) => addDays(MONDAY, i)), [{ weekday: 'long' }, { weekday: 'short' }])
/** Whether this phone writes 5/9 for the 5th of September, and not for the 9th of May. */
const DAY_FIRST = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'numeric' }).formatToParts(new Date(2024, 0, 31)).find(p => p.type === 'day' || p.type === 'month')?.type === 'day'

/** The words that name a day, such as 12, december, dec, 2026 and saturday. Only whole words count, or "mar" would find every March. */
const dateWords = (day: DayKey) => [
  String(Number(day.slice(8))), day.slice(0, 4), ...MONTHS[Number(day.slice(5, 7)) - 1]!, ...WEEKDAYS[((daysBetween(MONDAY, day) % 7) + 7) % 7]!,
]

/** Every day that something from a file belongs to, oldest first. */
export function daysOf(model: Omit<Model, 'diary' | 'insights' | 'notes' | 'marked' | 'range' | 'period'>): ToldDay[] {
  const { data, areaOfSave, spotOf, spots, tripOf } = model
  const areas = new Map(model.areas.map(a => [a.id, a]))
  const records = new Map(data.days.map(d => [d.date, d]))
  const saves = Map.groupBy(savesOf(data.points, areaOfSave, spotOf), s => s.day)
  const photos = new Map<DayKey, number>()
  for (const p of data.points) if (p.source === 'photo') photos.set(p.day, (photos.get(p.day) ?? 0) + 1)
  const cities = new Map<DayKey, Set<string>>()
  for (const p of data.points) if (p.city && p.source !== 'photo') cities.set(p.day, (cities.get(p.day) ?? new Set()).add(p.city))
  // An event of several days belongs to each of them, up to the last day that is listed.
  const newest = model.daysWithData.at(-1) ?? ''
  const events = new Map<DayKey, string[]>()
  for (const e of data.events) {
    const last = lastDayOf(e)
    for (let day = e.day; day <= last && day <= newest; day = addDays(day, 1)) events.set(day, [...(events.get(day) ?? []), e.title])
  }
  const lines = model.daysWithData.map(day => {
    const saved = saves.get(day) ?? []
    const named = [...new Set(saved.map(s => s.spot))].map(id => spots.get(id)!).filter(s => s.named)
    // Home is part of nearly every day, so it is only named on a day without any other named place.
    const away = named.filter(s => s.kind !== 'home')
    const line = {
      day,
      record: records.get(day),
      areas: [...new Set(saved.map(s => s.area))].map(id => areas.get(id)!),
      places: away.length ? away : named,
      photos: photos.get(day) ?? 0,
      events: events.get(day) ?? [],
      trip: tripOf(day),
    }
    // Only names are searched for, because the numbers of a position or a distance would be taken for dates. A town near a city
    // belongs to its area. The day says its name, so it is found by it too.
    const words = [...line.areas.map(a => (a.named ? a.name : a.city)), ...(cities.get(day) ?? []), line.trip && 'Trip', ...named.flatMap(s => [s.name, s.kind ? KIND_NAMES[s.kind] : '']), line.trip?.name, ...line.events]
    return { ...line, search: plain(words.filter(Boolean).join('\n')) }
  })
  const specials = specialsOf(model, lines, saves)
  return lines.map(line => ({ ...line, specials: specials.get(line.day) ?? [] }))
}

/** The diary: all days with what the person wrote about them, newest first. Screens take it from the model, which keeps it. */
export function diaryOf(days: ToldDay[], daysWithData: DayKey[], notes: Map<DayKey, DayNote>): DiaryDay[] {
  const told = new Map(days.map(line => [line.day, line]))
  return daysWithData.map((day): DiaryDay => {
    const line = told.get(day) ?? { day, areas: [], places: [], photos: 0, events: [], specials: [], search: '' }
    const { note, mark } = notes.get(day) ?? {}
    return note || mark ? { ...line, note, mark, search: `${line.search}\n${plain([note, mark && MARK_NAMES[mark]].filter(Boolean).join('\n'))}` } : line
  }).reverse()
}

/** Every year with any data, newest first. */
export const yearsOf = (daysWithData: DayKey[]): string[] => [...new Set(daysWithData.map(d => d.slice(0, 4)))].reverse()

/** They say nothing about a day, but the app writes them itself, as in "near Graz" or "Linz and Wels". */
const SMALL = new Set(['a', 'an', 'and', 'at', 'from', 'in', 'my', 'near', 'of', 'on', 'the', 'to', 'with'])
/** The same word, spelled in another way. */
const SAME: Record<string, string> = { furthest: 'farthest', trips: 'trip' }

/**
 * A date in numbers as its parts, with the month by its name: 12.12.2025, 12/12, 2025-12-12 or 12/2025. So it is found
 * like any other date.
 */
function dateIn(word: string): string[] | undefined {
  const [, a, b, c] = word.match(/^(\d{1,4})[./-](\d{1,4})(?:[./-](\d{2}|\d{4}))?$/) ?? []
  if (!a || !b) return undefined
  let [day, month, year] = a.length === 4 ? [c, b, a] : b.length === 4 ? [undefined, a, b] : DAY_FIRST ? [a, b, c] : [b, a, c]
  // Where only one of the two can be a month, that one is.
  if (day && Number(month) > 12) [day, month] = [month, day]
  const name = MONTHS[Number(month) - 1]?.[0]
  return name === undefined ? undefined : [...(day ? [String(Number(day))] : []), name, ...(year ? [year.length === 2 ? `20${year}` : year] : [])]
}

const isMonth = (word: string) => MONTHS.some(month => month.includes(word))
const ORDINAL = /^\d+(?:st|nd|rd|th)$/
/** The words as they were typed. "12. 12. 2025" is one, too. */
const typedIn = (text: string) => plain(text).replace(/(\d\.) +(?=\d)/g, '$1').split(/[\s,]+/).map(word => bare(word) || word).filter(Boolean)
/** The words of a search, with every date in the same form. */
function wordsOf(text: string) {
  const words = typedIn(text).flatMap(word => dateIn(word) ?? SAME[word] ?? word)
  // "12th December" is a date, and the "10th day at Gym" is none.
  const dated = words.some(isMonth) ? words.map(word => (ORDINAL.test(word) || isNumber(word) ? String(parseInt(word)) : word)) : words
  const telling = dated.filter(word => !SMALL.has(word))
  return telling.length ? telling : dated
}
const isNumber = (word: string) => /^\d+$/.test(word)
/** Whether a text contains a word. A number counts only as a word of its own, or 1 would find every "Q1" and "1:1". */
const contains = (text: string, word: string) => (isNumber(word) ? text.split(/[\s,;.()]+/).includes(word) : text.includes(word))

/** Only with one of these words is a search about what made days different. Otherwise "home" would find the days farthest from it. */
const SPECIAL = new Set(['new', 'again', 'farthest', 'longest', 'most', 'twice', 'first', 'earliest', 'latest', 'least', 'without', 'away', 'weekend'])
const asksForSpecial = (words: string[]) => words.some(word => SPECIAL.has(word) || ORDINAL.test(word))

/** Whether a day contains every word, with what else counts for it. */
function matcher(text: string) {
  const words = wordsOf(text)
  const isDate = words.some(isMonth) && words.some(isNumber)
  // "10.5" can be a day in May, and also the kilometers in a note. "38.5" isn't even a day.
  const typed = typedIn(text)
  const isBoth = typed.some(word => dateIn(word))
  return (d: DiaryDay, more = '') => (isBoth && typed.every(word => d.search.includes(word)))
    || words.every(word => dateWords(d.day).includes(word) || (!(isDate && (isMonth(word) || isNumber(word))) && (contains(d.search, word) || contains(more, word))))
}

/** What made a day different, and in a search the thing that it was about. */
export function specialFor(d: DiaryDay, text = ''): Special | undefined {
  const asked = asksForSpecial(wordsOf(text))
  return (asked ? d.specials.find(s => matcher(text)(d, plain(s.what))) : undefined) ?? d.specials[0]
}

/**
 * The days that contain every word, in a name, a trip, a note or the calendar, or in the date itself, such as "lisbon
 * march 2025". A month together with a number is a date, so those two are looked for nowhere else. "Most steps" and the
 * like find the days that were different in that way.
 */
export function findDays(diary: DiaryDay[], text: string): DiaryDay[] {
  const words = wordsOf(text)
  if (!words.length) return diary
  const fits = matcher(text)
  const asked = asksForSpecial(words)
  return diary.filter(d => fits(d) || (asked && d.specials.some(s => fits(d, plain(s.what)))))
}

/** The events that a search was about, so the line of a day can say why it was found. */
export function eventsFound({ events }: DiaryDay, text: string): string[] {
  const words = [...wordsOf(text), ...typedIn(text).filter(word => dateIn(word))]
  return events.filter(title => words.some(word => contains(plain(title), word)))
}

/** An area or a single place, as the Map shows it. */
export interface PlaceRef { kind: 'area' | 'spot'; id: string }

/** The days with a save or a photo at a place, the same ones that the Map counts there. A photo with a date in the future comes from a wrong clock. */
export function daysAt({ data, areaOfSave, spotOf, lastPlaceDay }: Pick<Model, 'data' | 'areaOfSave' | 'spotOf' | 'lastPlaceDay'>, place: PlaceRef): Set<DayKey> {
  const placeOf = place.kind === 'area' ? areaOfSave : spotOf
  return new Set(data.points.filter(p => p.day <= lastPlaceDay && placeOf.get(p.key) === place.id).map(p => p.day))
}

/** How many areas or places are named in one line before the rest is only counted. */
const MOST_NAMED = 3

/** A trip's own name, or the areas where its days were spent. */
export function tripTitle({ name, from, to }: Trip, { areas, areaOfDay }: Pick<Model, 'areas' | 'areaOfDay'>) {
  if (name) return name
  const ids = new Set(daysFrom(from, to).map(day => areaOfDay.get(day)))
  return areaList([...ids].flatMap(id => areas.find(a => a.id === id) ?? []), MOST_NAMED)
}

/** What days add up to, with how many of them it is known for, and whether one of them isn't over yet. */
export interface Total { value: number; days: number; unfinished: boolean }

export function totalOf(days: DiaryDay[], field: 'steps' | 'distanceKm'): Total | undefined {
  const known = days.flatMap(d => (d.record?.[field] === undefined ? [] : [d.record]))
  return known.length ? { value: known.reduce((sum, r) => sum + r[field]!, 0), days: known.length, unfinished: known.some(r => r.inProgress) } : undefined
}

/** What stands below a total of a trip or a year, such as "steps so far, known for 3 of 5 days". */
export const aboutTotal = (what: string, { days, unfinished }: Total, all: number) =>
  [what, unfinished && ' so far', days < all && `, known for ${formatCount(days)} of ${formatCount(all)} days`].filter(Boolean).join('')

/** A trip as one story: its days, and everything saved on them in one line of time. */
export interface TripStory {
  /** Oldest first. */
  days: DiaryDay[]
  /** Minutes count from the first midnight of the trip and run on over its days. */
  route: RoutePoint[]
  stops: Stop[]
  length: number
  steps?: Total
  km?: Total
  photos: number
}

export function tellTrip(model: Model, trip: Trip, diary: DiaryDay[]): TripStory {
  const days = diary.filter(d => d.day >= trip.from && d.day <= trip.to).toReversed()
  const route: RoutePoint[] = []
  const stops: Stop[] = []
  for (const { day } of days) {
    const start = daysBetween(trip.from, day) * DAY_MINUTES
    const story = tellDay(model.data, day, model.spots, model.spotOf)
    route.push(...story.route.map(p => ({ ...p, minute: p.minute + start })))
    for (const stop of story.stops) {
      const last = stops.at(-1)
      // Whoever wakes up where they went to bed never left, so the night doesn't start a new stop.
      if (last && last.spot.id === stop.spot.id) last.to = stop.to + start
      else stops.push({ ...stop, from: stop.from + start, to: stop.to + start })
    }
  }
  return {
    days,
    route,
    stops,
    length: lengthOf(trip) * DAY_MINUTES,
    steps: totalOf(days, 'steps'),
    km: totalOf(days, 'distanceKm'),
    photos: days.reduce((sum, d) => sum + d.photos, 0),
  }
}
