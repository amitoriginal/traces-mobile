import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { loadCityNames, type NameNear } from './data/cityNames'
import { readLoaded, readNames, readNotes } from './data/db'
import { makeSample } from './data/sample'
import { daysBetween, daysFrom, toDayKey } from './data/dates'
import type { Dataset, DayKey, DayMark, DayNote, DayRecord } from './data/types'
import { findAreas, type Area } from './stats/areas'
import { chosenHome, everydayAt, homeOf, isEveryday, mainCities, nightsAtHome, savesOf, tripsOf, type Trip } from './stats/cities'
import { lastFullDay, period, photoSeries, type DayValue, type Period, type Range } from './stats/daily'
import { daysOf, diaryOf, type DiaryDay, type ToldDay } from './stats/diary'
import { findInsights, type Insight } from './stats/insights'
import { findSpots, type Spot } from './stats/spots'

const FAILED = 'failed'
const notOpened = (error: unknown) => {
  console.error('Stored data could not be opened', error)
  return FAILED as typeof FAILED
}

/**
 * What is stored on this device, or the made-up person while there is nothing yet. It is read in three parts, and the notes
 * stay apart from the rest. Saving one changes nothing of what came from files, and after some years that is a lot.
 * Nobody may take the made-up person for what is left of their own data, so `failed` says that a part could not be read.
 */
export function useDataset(): { data?: Dataset; notes?: DayNote[]; failed: boolean } {
  const loaded = useLiveQuery(() => readLoaded().catch(notOpened), [])
  const names = useLiveQuery(() => readNames().catch(notOpened), [])
  const notes = useLiveQuery(() => readNotes().catch(notOpened), [])
  const data = useMemo((): Dataset | undefined => {
    if (!loaded || !names || loaded === FAILED || names === FAILED) return undefined
    const isEmpty = !loaded.days.length && !loaded.points.length && !loaded.screen.length && !loaded.events.length
    return isEmpty ? makeSample() : { isSample: false, ...loaded, ...names, dayNotes: [] }
  }, [loaded, names])
  return { data, notes: data?.isSample ? data.dayNotes : notes === FAILED ? undefined : notes, failed: [loaded, names, notes].includes(FAILED) }
}

export interface Model {
  data: Dataset
  range: Range
  period: Period
  /** The last day with final totals. Averages end here. */
  lastDay: DayKey
  /** Places need no final totals, so they are shown up to today. */
  lastPlaceDay: DayKey
  steps: DayValue[]
  distance: DayValue[]
  floors: DayValue[]
  /** Seconds of screen time for each day. */
  screen: DayValue[]
  photos: DayValue[]
  /** The day that was still in progress at the last save. */
  unfinished?: DayRecord & { isToday: boolean }
  areas: Area[]
  areaOfDay: Map<DayKey, string>
  /** The area each save belongs to. */
  areaOfSave: Map<string, string>
  /** The chosen home city, or the one with the most days until one is chosen. */
  home?: Area
  /** The other city of everyday life, and a third one visited now and then, from the last twelve months. */
  city?: Area
  third?: Area
  /** Home and the other city at the time of a day, once enough days were spent there. Days anywhere else are days away. */
  everydayOn: (day: DayKey) => Set<string>
  homeChosen: boolean
  spots: Map<string, Spot>
  /** The single place each save belongs to. */
  spotOf: Map<string, string>
  /** Every day with any data, or with own words when its files are gone, oldest first. */
  daysWithData: DayKey[]
  /** What stands out. Drawing weeks again and again takes a while, so it is worked out when the Overview first asks for it. */
  insights: () => Insight[]
  /** What the person wrote about days, and how they marked them. */
  notes: Map<DayKey, DayNote>
  marked: Map<DayKey, DayMark>
  /** Days in a row away from both main cities. */
  trips: Trip[]
  tripOf: (day: DayKey) => Trip | undefined
  /** Every day as a line of the diary, newest first. It is worked out when a screen first asks for it, and then kept. */
  diary: () => DiaryDay[]
}

function series(days: DayRecord[], field: 'steps' | 'distanceKm' | 'floors', lastDay: DayKey): DayValue[] {
  return days.flatMap(d => (d[field] === undefined || d.inProgress || d.date > lastDay ? [] : [{ date: d.date, value: d[field] }]))
}

/** Everything that depends neither on the chosen period nor on what was written about days. */
function analyze(data: Dataset, nameNear?: NameNear, today = toDayKey(new Date())) {
  const lastDay = lastFullDay(data, today)
  if (!lastDay) return undefined
  const totals = new Map<DayKey, number>()
  for (const r of data.screen) if (r.date <= lastDay) totals.set(r.date, (totals.get(r.date) ?? 0) + r.seconds)
  const steps = series(data.days, 'steps', lastDay)
  const screen = [...totals].map(([date, value]) => ({ date, value }))
  const { areas, areaOfDay, areaOfSave } = findAreas(data.points, data.areaNames, nameNear)
  const home = homeOf(areas, data.home)
  // A single place says where it lies itself. An area reaches far, so its own text can be wrong for a place at its rim.
  const nameOfArea = new Map(areas.filter(a => a.named).map(a => [a.id, a.name]))
  const { spots, spotOf } = findSpots(data.points, data.spotNames, (spot, firstSave) => {
    const area = nameOfArea.get(areaOfSave.get(firstSave)!)
    return area ? `near ${area}` : nameNear?.(spot.lat, spot.lon)?.text
  })
  const lastPlaceDay = data.points.reduce((max, p) => (p.day > max && p.day <= today ? p.day : max), lastDay)
  const { city, third } = home ? mainCities(areas, areaOfDay, home, lastPlaceDay) : {}
  // Days in a second city that is rarely visited are days away, so they can be a trip.
  const second = city && isEveryday(areaOfDay, city.id, lastPlaceDay) ? city : undefined
  const everydayOn = everydayAt(areaOfDay, [home, second].flatMap(a => a?.id ?? []))
  // A camera with a wrong clock can date a photo years ahead, and nobody has been on that trip yet.
  const sofar = new Map([...areaOfDay].filter(([day]) => day <= today))
  const trips = home ? tripsOf(sofar, everydayOn, data.tripNames, nightsAtHome(savesOf(data.points, areaOfSave, spotOf), everydayOn)) : []
  const tripByDay = new Map(trips.flatMap(t => daysFrom(t.from, t.to).map(day => [day, t] as const)))
  const daysWithData = [...new Set([...data.days.map(d => d.date), ...data.points.map(p => p.day), ...data.screen.map(r => r.date), ...data.events.map(e => e.day)])].filter(d => d <= today).sort()
  const newest = data.days.at(-1)
  const base = {
    data, lastDay, lastPlaceDay, steps, screen, areas, areaOfDay, areaOfSave, home, city, third, everydayOn, homeChosen: Boolean(chosenHome(areas, data.home)), spots, spotOf, daysWithData,
    trips, tripOf: (day: DayKey) => tripByDay.get(day),
    distance: series(data.days, 'distanceKm', lastDay),
    floors: series(data.days, 'floors', lastDay),
    photos: photoSeries(data.points, lastDay),
    unfinished: newest && (newest.inProgress || newest.date > lastDay) ? { ...newest, isToday: newest.date === today } : undefined,
    firstDay: [data.days[0]?.date, data.points[0]?.day, screen[0]?.date].filter(d => d !== undefined).sort()[0] ?? lastDay,
  }
  // What made each day different takes the longest of all, so it is worked out when a screen first asks for the diary.
  let told: ToldDay[] | undefined
  return { ...base, second, today, days: () => (told ??= daysOf(base)) }
}

/** With what was written about days. That changes often, and nothing else has to be worked out again for it. */
function withNotes({ second, today, days, ...base }: NonNullable<ReturnType<typeof analyze>>, dayNotes: DayNote[]): Omit<Model, 'range' | 'period'> & { firstDay: DayKey } {
  const notes = new Map(dayNotes.map(n => [n.day, n]))
  const marked = new Map(dayNotes.flatMap(n => (n.mark ? [[n.day, n.mark] as const] : [])))
  // A day whose files are gone still has the words about it.
  const daysWithData = [...new Set([...base.daysWithData, ...[...notes.keys()].filter(day => day <= today)])].sort()
  const { steps, screen, lastDay, home, areaOfDay } = base
  let lines: DiaryDay[] | undefined
  let found: Insight[] | undefined
  return {
    ...base, data: { ...base.data, dayNotes }, notes, marked, daysWithData,
    diary: () => (lines ??= diaryOf(days(), daysWithData, notes)),
    insights: () => (found ??= findInsights({ steps, screen, lastDay, home, second, areaOfDay, marked: new Set(marked.keys()) })),
  }
}

/** Without a chosen period, it starts at 90 days, or at 30 when there is not much data yet. */
function withPeriod(base: ReturnType<typeof withNotes>, chosen?: Range): Model {
  // A year that was chosen before other files were loaded can be gone, and then there is all time to look at.
  const isGone = typeof chosen === 'string' && chosen !== 'all' && !base.daysWithData.some(d => d.startsWith(chosen))
  const range = isGone ? 'all' : chosen ?? (daysBetween(base.firstDay, base.lastDay) < 45 ? 30 : 90)
  return { ...base, range, period: period(range, base.lastDay, base.firstDay) }
}

export function buildModel(data: Dataset, chosen?: Range, nameNear?: NameNear): Model | undefined {
  const base = analyze(data, nameNear)
  return base && withPeriod(withNotes(base, data.dayNotes), chosen)
}

/** What the places are near that came without the name of a city, as photos do. Only then the list of cities is loaded. */
function useNameNear(data: Dataset | undefined) {
  const wanted = useMemo(() => data?.points.some(p => !p.city) ?? false, [data])
  const [answer, setAnswer] = useState<{ nameNear?: NameNear }>()
  useEffect(() => {
    if (!wanted || answer) return
    let closed = false
    loadCityNames().then(nameNear => ({ nameNear }), error => {
      console.warn('The names of cities could not be loaded, so positions are shown', error)
      return {}
    }).then(found => { if (!closed) setAnswer(found) })
    return () => { closed = true }
  }, [wanted, answer])
  return { nameNear: answer?.nameNear, known: data !== undefined && (!wanted || answer !== undefined) }
}

export function useModel({ data, notes }: Pick<ReturnType<typeof useDataset>, 'data' | 'notes'>, chosen: Range | undefined, today: DayKey): Model | undefined {
  const { nameNear, known } = useNameNear(data)
  // The first screen waits for the names, so none of them changes under someone's eyes. Later nothing disappears for them.
  const [started, setStarted] = useState(false)
  if (known && !started) setStarted(true)
  // One value for both, or the moment of starting would count as a change and everything would be worked out twice.
  const ready = known || started
  const base = useMemo(() => (data && ready ? analyze(data, nameNear, today) : undefined), [data, nameNear, ready, today])
  const told = useMemo(() => base && notes && withNotes(base, notes), [base, notes])
  return useMemo(() => told && withPeriod(told, chosen), [told, chosen])
}
