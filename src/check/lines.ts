import { catchUp } from '@web/data/catchUp'
import { loadCityNames } from '@web/data/cityNames'
import { addDays, formatClock } from '@web/data/dates'
import { deleteEverything, loadFiles, readEntries, readLoaded, readStored } from '@web/data/db'
import { makeSample } from '@web/data/sample'
import type { Dataset } from '@web/data/types'
import { buildModel, type Model } from '@web/model'
import { journeysBetween, minutesByKind, minutesPer, partsOf, partsWithin, photosOn, savesOf, startOf, stretchesOf, typicalDay, usualJourney, weekendCity, weeksOf, wholeDays } from '@web/stats/cities'
import { buckets, changeOf, compare, weekdayPattern, weekendSplit, within, yearBefore, type Range } from '@web/stats/daily'
import { tellDay } from '@web/stats/day'
import { findDays, tellTrip, tripTitle, yearsOf } from '@web/stats/diary'
import { mapBubbles, type Layer } from '@web/stats/mapData'
import { onThisDay } from '@web/stats/onThisDay'
import { unnamedPlaces } from '@web/stats/unnamed'
import { tellYear } from '@web/stats/year'
import { formatDuration, formatKm, formatTripDays } from '@web/ui/format'

/** The day on which the made-up person lives, and the last one of the made-up files. It is long over, so no result depends on the date. */
export const TODAY = '2026-12-16'
const LAYERS: Layer[] = ['time', 'steps', 'screen', 'photos']
const SEARCHES = ['madrid', 'cafe', 'december 2026', '12/12', 'most steps', 'trip', 'dentist', 'near', 'leave']

/**
 * A value as one line. Places and areas inside of something else are only named, because each has its own line. Engines can
 * differ in the last of about sixteen digits of a number, and nobody sees those, so ten are enough.
 */
const say = (value: unknown) => JSON.stringify(value, (key, part: unknown) => {
  if (typeof part === 'number') return Number.isFinite(part) ? Number(part.toPrecision(10)) : String(part)
  if (part instanceof Map || part instanceof Set) return [...part]
  return key && part && typeof part === 'object' && 'named' in part && 'name' in part ? part.name : part
}) ?? 'nothing'

/** Everything that screens show of some data, worked out by all the rules, as lines that can be compared. */
export function linesOf(model: Model): string[] {
  const lines: string[] = []
  const add = (name: string, value: unknown) => { lines.push(`${name}: ${say(value)}`) }
  const { data, areas, spots, spotOf, home, city, third, lastDay, lastPlaceDay, daysWithData, trips } = model
  const diary = model.diary()

  add('days', { lastDay, lastPlaceDay, first: daysWithData[0], count: daysWithData.length, unfinished: model.unfinished })
  add('cities', { home, city, third, homeChosen: model.homeChosen })
  for (const area of areas) add('area', area)
  for (const spot of spots.values()) add('place', spot)
  for (const place of unnamedPlaces(model, [])) add('place without a name', place)
  for (const insight of model.insights()) add('finding', insight)
  add('left to save', catchUp(data, addDays(TODAY, 3), { files: [] }))

  for (const { day, specials, trip, ...line } of diary) {
    add(day, { ...line, trip: trip && formatTripDays(trip, true) })
    for (const special of specials) add(`${day} star`, special)
    const { entries, stops, route, sleeps, hourly, topApps, weather, screenSeconds = 0, record } = tellDay(data, day, spots, spotOf)
    add(`${day} story`, { route: route.length, stops: stops.map(s => [s.spot.name, s.from, s.to]), sleeps, hourly, topApps, weather, onScreen: formatDuration(screenSeconds), distance: formatKm(record?.distanceKm ?? 0) })
    for (const { minute, until, title, detail, hours } of entries) add(`${day} at ${formatClock(minute)}`, [title, detail, until, hours?.length])
  }
  for (const trip of trips) {
    const { days, route, stops, ...story } = tellTrip(model, trip, diary)
    add(`trip ${formatTripDays(trip, true)}`, { title: tripTitle(trip, model), days: days.length, route: route.length, stops: stops.length, ...story })
  }
  for (const year of yearsOf(daysWithData)) {
    const { special, top, ...story } = tellYear(model, year, diary, TODAY)
    add(`year ${year}`, { ...story, special: special.length, top: top.map(d => d.day) })
  }
  for (const text of SEARCHES) add(`search ${text}`, findDays(diary, text).map(d => d.day))
  for (const day of [TODAY, '2027-01-01', '2028-02-29']) add(`on this day ${day}`, onThisDay(diary, day).map(m => ({ ...m, line: m.line.day })))
  return lines
}

/** The same for what Trends and the map show of a period. */
export function linesOfPeriod(model: Model): string[] {
  const lines: string[] = []
  const add = (name: string, value: unknown) => { lines.push(`${model.range} ${name}: ${say(value)}`) }
  const { data, period: p, areaOfDay, areaOfSave, spots, spotOf, home, city, third, lastDay, lastPlaceDay } = model
  add('period', p)
  for (const [name, series] of Object.entries({ steps: model.steps, distance: model.distance, floors: model.floors, screen: model.screen, photos: model.photos })) {
    add(`${name} bars`, buckets(series, p))
    const { weekend, weekdays } = weekendSplit(within(series, p))
    add(`${name} compared`, { change: changeOf(series, p), yearBefore: yearBefore(series, p), weekend: compare(weekend, weekdays), weekdays: weekdayPattern(within(series, p)).map(d => d.typical) })
  }
  // The circles of a year are among those of all time.
  for (const layer of typeof model.range === 'number' ? LAYERS : []) for (const close of [false, true]) for (const bubble of mapBubbles(model, layer, close)) add(`map of ${layer}${close ? ', close' : ''}`, bubble)
  if (!home || !city) return lines

  const ids = { home: home.id, city: city.id, third: third?.id }
  const saves = savesOf(data.points, areaOfSave, spotOf)
  const journeys = journeysBetween(saves, home.id, city.id)
  const parts = partsOf(stretchesOf(saves, 'area'), journeys, ids)
  const atSpots = stretchesOf(saves, 'spot')
  add('usual journey', usualJourney(journeys))
  add('city at weekends', weekendCity(areaOfDay, home.id, city.id))
  for (const area of [home, city]) {
    const days = wholeDays(areaOfDay, saves, journeys, ids, area.id, p.from, lastDay)
    add(`whole days in ${area.name}`, { days: days.length, photos: photosOn(days, data.points).reduce((sum, d) => sum + d.value, 0) })
    add(`usual day in ${area.name}`, typicalDay(saves, area.id, p.from, lastPlaceDay).map(t => ({ ...t, spot: t.spot && spots.get(t.spot)?.name })))
  }
  // Every week belongs to all time, so the other periods have nothing new.
  for (const monday of model.range === 'all' ? weeksOf({ ...p, to: lastPlaceDay }, saves) : []) {
    const [from, to] = [startOf(monday), startOf(addDays(monday, 7))]
    const inWeek = partsWithin(parts, from, to)
    add(`week ${monday}`, { parts: inWeek.map(w => [w.from, w.to, w.where]), minutes: minutesPer(inWeek), kinds: minutesByKind(atSpots, spot => spots.get(spot)?.kind, from, to) })
  }
  return lines
}

const RANGES: Range[] = ['all', 30, 90, 365, '2025', '2026']
type NameNear = Awaited<ReturnType<typeof loadCityNames>>

function everything(data: Dataset, nameNear?: NameNear) {
  const model = (range: Range) => buildModel(data, range, nameNear)!
  return [...linesOf(model('all')), ...RANGES.flatMap(range => linesOfPeriod(model(range)))]
}

export const linesOfPerson = () => everything(makeSample(TODAY))

/** From files as the shortcuts write them: read, combined, stored and worked out, with the names of cities for photos. */
export async function linesOfFiles(files: { name: string; text: string }[]) {
  await deleteEverything()
  const { problems, ...found } = await loadFiles(files.map(({ name, text }) => ({ name, size: text.length, text: () => Promise.resolve(text) })))
  const data: Dataset = { isSample: false, ...await readLoaded(), ...await readEntries() }
  const stored = await readStored()
  return [
    `loaded: ${say(found)}`, ...problems.map(problem => `problem: ${say(problem)}`),
    // Not their size, because the page Check reads JSON files in another form.
    ...stored.files.map(file => `file: ${say({ ...file, size: undefined })}`),
    ...everything(data, await loadCityNames()),
  ]
}

/** How long the first screen, the diary with its stars, and the findings of Trends take with so many years, in milliseconds. */
export function measure(years: number) {
  const data = makeSample(TODAY, years * 365)
  const at = [performance.now()]
  const model = buildModel(data)!
  at.push(performance.now())
  model.diary()
  at.push(performance.now())
  model.insights()
  at.push(performance.now())
  const [first, diary, findings] = at.slice(1).map((end, i) => Math.round(end - at[i]!))
  return { places: data.points.length, first: first!, diary: diary!, findings: findings! }
}
