import { addDays, DAY_MINUTES, dayNumber, daysBetween, daysFrom, formatClock, formatDay, weekday } from '../data/dates'
import { distanceKm } from '../data/parse'
import type { DayKey } from '../data/types'
import type { Model } from '../model'
import { formatCount, formatDuration, formatSpan, listed } from '../ui/format'
import { shortName } from './areas'
import { lengthOf, startOf, type Save, type Trip } from './cities'
import { median, PHOTO_GAP } from './daily'
import type { DiaryDay } from './diary'
import { momentsOf, type Night } from './moments'

/**
 * What made a day different. There is one rule for every kind of data: when was it last like this? The app goes back day
 * by day until one had at least as much. What lies longest ago says most, and it has to be this many days ago. With 30
 * days, three days of one week in real data all had "the most steps" since the same date.
 */
const LEAST_SINCE = 60
/** In the first weeks of someone's data no day before can be that long ago. There, a day that beats at least this many counts. */
const LEAST_KNOWN = 30
/** Coming back somewhere is only worth a word after this many days. */
const LONG_AWAY = 90
/**
 * How many days in a row may be unknown before the search ends there, because one of them could have had more. Steps,
 * places and screen time are saved for every day, so a missing one is a gap. Photos, rides and words such as "sleep" are
 * not there every day.
 */
const GAP = { none: 0, words: 7, rides: 14, photos: PHOTO_GAP, weekly: 6 }

export type SpecialKind =
  | 'first' | 'again' | 'count' | 'far' | 'trip' | 'steps' | 'usual' | 'floors' | 'photos' | 'places' | 'home' | 'weekend'
  | 'early' | 'late' | 'night' | 'ride' | 'screen' | 'without'

/** What comes first when two things were last like this on the same day, or never. Where someone was says more than how much. */
const ORDER: SpecialKind[] = ['far', 'first', 'again', 'trip', 'weekend', 'count', 'steps', 'floors', 'photos', 'places', 'home', 'usual', 'early', 'late', 'night', 'ride', 'screen', 'without']

export interface Special {
  kind: SpecialKind
  /** How many days ago it was last like this. The more, the more special. No day at all was like the best one. */
  days: number
  /** What was special, such as "Most steps". The search looks here, because it holds no dates of other days. */
  what: string
  /** The same with since when, such as "Most steps since 8 Feb". */
  title: string
  /** The number behind it, such as "21,296 steps". */
  detail?: string
}

interface Value { day: DayKey; value: number }
export interface LastLike extends Value {
  days: number
  since?: DayKey
  /** Whether no day of all those before was like it, with no gap that could hide one. */
  never?: true
}

/**
 * For each day the last one before it with at least the same value. Where more than `gap` days in a row are unknown, the
 * search ends. Then `days` says how far back it is known, and `since` is missing.
 */
export function lastLike(values: Value[], gap: number): LastLike[] {
  // Only days that no later one has beaten can be an answer, so each day is looked at once and not again for every other.
  let unbeaten: { day: DayKey; at: number; value: number }[] = []
  let start = 0
  let gaps = -1
  let before = -Infinity
  return values.map(({ day, value }) => {
    const at = dayNumber(day)
    if (at - before > gap + 1) {
      unbeaten = []
      start = at
      gaps++
    }
    before = at
    while (unbeaten.length && unbeaten.at(-1)!.value < value) unbeaten.pop()
    const last = unbeaten.at(-1)
    unbeaten.push({ day, at, value })
    return last ? { day, value, days: at - last.at, since: last.day } : { day, value, days: at - start, ...(gaps ? {} : { never: true }) }
  })
}

const dateOf = (since: DayKey, day: DayKey) => formatDay(since, { day: 'numeric', month: 'short', ...(since.slice(0, 4) === day.slice(0, 4) ? {} : { year: 'numeric' }) })
/** Rounded down, so it never says more than is known. */
const spanOf = (days: number) => (days < 92 ? `${days} days` : days < 731 ? `${Math.floor(days / 30.44)} months` : `${Math.floor(days / 365.25)} years`)
const sinceWhen = ({ since, days, day }: LastLike) => (since ? `since ${dateOf(since, day)}` : `in ${spanOf(days)}`)
const isLongAgo = ({ never, days }: LastLike) => days >= (never ? LEAST_KNOWN : LEAST_SINCE)

/** Who walks more than this has been out, even if every save of the day was made at home. */
const STEPS_AT_HOME = 4000
/**
 * A day at home needs saves all through it, or it could be a day at the office whose save at noon was skipped. Between these
 * hours, no two of them may lie farther apart than this. In minutes.
 */
const AT_HOME = { from: 9 * 60, to: 20 * 60, apart: 390 }
/** Someone who gets up for less than this, in minutes, is still in the same night. */
const AWAKE = 120
/** A night begins before six in the morning and ends before two in the afternoon. Anything else is a nap. In minutes. */
const LATEST_BED = 360
const LATEST_UP = 840
/** From here on, going to sleep belongs to the evening, and before it to an afternoon. */
const EVENING = 1080

/** What a day with a first visit says before the names of the places. */
export const NEW_HERE = 'New in Traces: '

/** The visits to a place that are worth a word. */
const ROUND = [10, 25, 50, 100, 200, 300, 400, 500, 1000]

/**
 * The night that ended on a day, joined from its pieces. A nap is no night, not even a long one in the afternoon: a night
 * begins before six in the morning and ends before two. Whoever was up for hours in between had no clear one.
 */
function nightOf(pieces: Night[]): Night | undefined {
  const parts = pieces.filter(n => n.bed <= LATEST_BED && n.up <= LATEST_UP).sort((a, b) => a.bed - b.bed)
  if (!parts.length || parts.some((n, i) => i > 0 && n.bed - parts[i - 1]!.up > AWAKE)) return undefined
  const slept = Math.round(parts.reduce((sum, n) => sum + n.slept, 0))
  return slept >= 180 ? { bed: parts[0]!.bed, up: parts.at(-1)!.up, slept } : undefined
}

/** The longest that someone can have been away in a row. Two trips with nothing known in between may have been one. */
function longestAway(trips: Trip[], areaOfDay: Map<DayKey, string>) {
  let longest = 0
  let from: DayKey | undefined
  trips.forEach((trip, i) => {
    const before = trips[i - 1]
    const unknown = before && daysFrom(addDays(before.to, 1), addDays(trip.from, -1)).every(day => !areaOfDay.has(day))
    if (!unknown) from = trip.from
    longest = Math.max(longest, daysBetween(from!, trip.to) + 1)
  })
  return longest
}

type Source = Pick<Model, 'data' | 'home' | 'everydayOn' | 'areaOfDay' | 'areaOfSave' | 'areas' | 'spots' | 'spotOf' | 'trips' | 'lastDay'>
type Line = Pick<DiaryDay, 'day' | 'record' | 'areas' | 'photos'>

/** Everything that made each day different, the most special first. `lines` come oldest first, and `saves` in order. */
export function specialsOf(model: Source, lines: Line[], savesOn: Map<DayKey, Save[]>): Map<DayKey, Special[]> {
  const { data, home, everydayOn, areaOfDay, areaOfSave, areas, spots, spotOf, trips, lastDay } = model
  const found = new Map<DayKey, Map<SpecialKind, Special>>()
  /** Of one kind only the most special one counts, such as one of three areas someone came back to. */
  const add = (day: DayKey, special: Special) => {
    if (!found.has(day)) found.set(day, new Map())
    const kinds = found.get(day)!
    if (special.days > (kinds.get(special.kind)?.days ?? -1)) kinds.set(special.kind, special)
  }
  /**
   * The rule for one kind of data. `tell` gives the words before "since", and the number behind them. One day has the most
   * of all, unless another one could have had `most`, as far as anything tells. Values that only say yes or no have no best.
   */
  const record = (kind: SpecialKind, values: Value[], gap: number, tell: (value: number, day: DayKey) => [what: string, detail?: string] | undefined, most = -Infinity) => {
    const isKnown = values.length >= LEAST_KNOWN && daysBetween(values[0]!.day, values.at(-1)!.day) >= LEAST_SINCE
    const top = isKnown ? values.reduce((best, v) => (v.value > best.value ? v : best)) : undefined
    const best = top && top.value >= most ? top.day : undefined
    for (const last of lastLike(values, gap)) {
      const said = last.day === best || isLongAgo(last) ? tell(last.value, last.day) : undefined
      if (said) add(last.day, { kind, days: last.day === best ? Infinity : last.days, what: said[0], title: `${said[0]} ${last.day === best ? 'in Traces' : sinceWhen(last)}`, ...(said[1] ? { detail: said[1] } : {}) })
    }
  }
  /** The same for something that names no day it was last like this. */
  const say = (day: DayKey, kind: SpecialKind, days: number, what: string, detail?: string) => add(day, { kind, days, what, title: what, ...(detail ? { detail } : {}) })
  const yes = (is: boolean) => Number(is)

  // Totals only grow, so a day that isn't over yet could still have more. For photos and places that makes it no less true.
  const over = lines.filter(l => l.record && !l.record.inProgress && l.day <= lastDay)
  const totals = (field: 'steps' | 'floors') => over.flatMap(l => (l.record![field] === undefined ? [] : [{ day: l.day, value: l.record![field] }]))
  const steps = totals('steps')
  /** The usual steps of a weekday, from the ten weeks before. */
  const stepsAt = new Map(steps.map(s => [dayNumber(s.day), s.value]))
  const usual = new Map<DayKey, number>()
  for (const { day } of steps) {
    const at = dayNumber(day)
    const known = Array.from({ length: 10 }, (_, i) => stepsAt.get(at - 7 * (i + 1))).filter(v => v !== undefined)
    if (known.length >= 6) usual.set(day, median(known))
  }
  const nameOfDay = (day: DayKey) => formatDay(day, { weekday: 'long' })
  /** The most so far, also of a day that isn't over yet. It has no star, but no other day has the most of all then. */
  const soFar = (field: 'steps' | 'floors') => Math.max(0, ...lines.map(l => l.record?.[field] ?? 0))
  record('steps', steps, GAP.none, (v, day) => (v >= 5000 ? ['Most steps', `${formatCount(v)} steps${usual.has(day) ? `, usually ${formatCount(usual.get(day)!)} on a ${nameOfDay(day)}` : ''}`] : undefined), soFar('steps'))
  record('floors', totals('floors'), GAP.none, v => (v >= 8 ? ['Most floors', `${formatCount(v)} floors`] : undefined), soFar('floors'))
  record('photos', lines.filter(l => l.photos).map(l => ({ day: l.day, value: l.photos })), GAP.photos, v => (v >= 8 ? ['Most photos', `${formatCount(v)} photos`] : undefined))

  // Twice as much as on the same weekday of the last ten weeks, for the first time in a while.
  for (let w = 0; w < 7; w++) {
    const twice = steps.filter(s => usual.has(s.day) && weekday(s.day) === w).map(s => ({ day: s.day, value: yes(s.value >= 8000 && s.value >= 2 * usual.get(s.day)!) }))
    for (const last of lastLike(twice, GAP.weekly)) {
      const { day, value, days } = last
      if (value && isLongAgo(last)) say(day, 'usual', days, `Twice the steps of your usual ${nameOfDay(day)}`, `${formatCount(stepsAt.get(dayNumber(day))!)} steps, usually ${formatCount(usual.get(day)!)}`)
    }
  }

  // Where someone was, from every save and every photo. The line of a day leaves photos out when there are saves, because
  // a photo can come from someone else's phone. So a photo alone brings no star, but it can keep one from being untrue.
  const pointsOn = Map.groupBy(data.points, p => p.day)
  const areaById = new Map(areas.map(a => [a.id, a]))
  const placed = lines.filter(l => l.areas.length)
  if (home) {
    const farthest = new Map(placed.map(l => [l.day, [...new Set(pointsOn.get(l.day)!.map(p => areaOfSave.get(p.key)!))].map(id => areaById.get(id)!)
      .map(area => ({ area, km: Math.round(distanceKm(home.lat, home.lon, area.lat, area.lon) / 10) * 10 })).sort((a, b) => b.km - a.km)[0]!]))
    const areasOf = new Map(placed.map(l => [l.day, l.areas]))
    record('far', [...farthest].map(([day, { km }]) => ({ day, value: km })), GAP.photos, (v, day) => {
      const { area } = farthest.get(day)!
      // The second city counts too. Someone who lives 270 km from home during the week isn't far away at 100 km.
      return v >= 50 && !everydayOn(day).has(area.id) && areasOf.get(day)!.includes(area) ? ['Farthest from home', `${formatCount(v)} km, ${shortName(area)}`] : undefined
    })
  }

  // Days on which a shortcut saved places. On the others only photos tell where someone was, and not everything they did.
  const savedDays = new Set(data.points.filter(p => p.source !== 'photo').map(p => p.day))
  const photographed = new Set(data.points.filter(p => p.source === 'photo').map(p => `${p.day} ${areaOfSave.get(p.key)}`))
  const lastAt = new Map<string, DayKey>()
  const daysAt = new Map<string, { first: DayKey; count: number }>()
  let knownFrom: DayKey | undefined
  let before: DayKey | undefined
  let savedFrom: DayKey | undefined
  let savedRun: DayKey | undefined
  let savedBefore: DayKey | undefined
  for (const l of placed) {
    if (!before || daysBetween(before, l.day) > GAP.photos + 1) knownFrom = l.day
    before = l.day
    const saved = savesOn.get(l.day)!
    const points = pointsOn.get(l.day)!
    const isSaved = savedDays.has(l.day)
    if (isSaved) {
      savedFrom ??= l.day
      if (!savedBefore || daysBetween(savedBefore, l.day) > 1) savedRun = l.day
      savedBefore = l.day
    }
    /** Whether a place is new here, or the day someone was there before a long time away. */
    const visit = (id: string, start: DayKey | undefined, known: DayKey | undefined): 'new' | DayKey | undefined => {
      const last = lastAt.get(id)
      if (!last) return start && daysBetween(start, l.day) >= LEAST_KNOWN ? 'new' : undefined
      return known && last >= known && daysBetween(last, l.day) >= LONG_AWAY ? last : undefined
    }
    const again = (name: string, last: DayKey) => {
      const what = `${name.charAt(0).toUpperCase()}${name.slice(1)} again`
      add(l.day, { kind: 'again', days: daysBetween(last, l.day), what, title: `${what}, last on ${dateOf(last, l.day)}` })
    }
    const fresh = new Set<string>()
    for (const area of l.areas) {
      const name = shortName(area)
      if (everydayOn(l.day).has(area.id) || !(area.named || area.near)) continue
      // One save on the way through is no visit. A second one, a photo there, or most of the day is.
      const stayed = !isSaved || saved.filter(s => s.area === area.id).length > 1 || areaOfDay.get(l.day) === area.id || photographed.has(`${l.day} ${area.id}`)
      if (!stayed) continue
      const last = visit(name, placed[0]!.day, knownFrom)
      if (last === 'new') fresh.add(name)
      else if (last) again(name, last)
    }
    for (const id of new Set(saved.map(s => s.spot))) {
      const spot = spots.get(id)!
      if (!spot.named || spot.kind === 'home') continue
      // Photos show only a few of the visits to a single place, so before the saves began nobody knows the last one.
      const last = visit(id, savedFrom, savedRun)
      if (last === 'new') fresh.add(spot.name)
      else if (last) again(spot.name, last)
    }
    // The same days that the Map counts there.
    for (const id of new Set(points.map(p => spotOf.get(p.key)!))) {
      const spot = spots.get(id)!
      const { first, count } = daysAt.get(id) ?? { first: l.day, count: 0 }
      daysAt.set(id, { first, count: count + 1 })
      const span = daysBetween(first, l.day)
      // Not at home or work, or any other place where someone is on more than every second day.
      if (!spot.named || spot.kind === 'home' || spot.kind === 'work') continue
      if (ROUND.includes(count + 1) && span >= Math.max(LEAST_KNOWN, (count + 1) * 2)) say(l.day, 'count', span, `${formatCount(count + 1)}th day at ${spot.name} in Traces`, `First on ${dateOf(first, l.day)}`)
    }
    // From now on someone was there, also with a single save on the way or with nothing but a photo.
    for (const p of points) {
      lastAt.set(shortName(areaById.get(areaOfSave.get(p.key)!)!), l.day)
      lastAt.set(spotOf.get(p.key)!, l.day)
    }
    if (fresh.size) {
      const names = [...fresh]
      // "near Graz, Linz and Wels" instead of three times "near".
      const near = names.length > 1 && names.every(name => name.startsWith('near '))
      say(l.day, 'first', daysBetween(placed[0]!.day, l.day), `${NEW_HERE}${near ? `near ${listed(names.map(name => name.slice(5)), 3)}` : listed(names, 3)}`)
    }
  }

  // The rest about places needs days that were saved, not only photographed.
  const kept = placed.filter(l => l.day <= lastDay && savedDays.has(l.day))
  // A track has a point for every moment of the way, which is no place. A photo counts where a save was made that day too.
  // One from anywhere else can come from someone else's phone. It brings no star, but it can keep one from being untrue.
  const placesOn = (day: DayKey, everyPhoto: boolean) => {
    const there = new Set(savesOn.get(day)!.map(s => s.area))
    return new Set(pointsOn.get(day)!.filter(p => p.source === 'log' || (p.source === 'photo' && (everyPhoto || there.has(areaOfSave.get(p.key)!)))).map(p => spotOf.get(p.key))).size
  }
  record('places', kept.map(l => ({ day: l.day, value: placesOn(l.day, true) })), GAP.none, (v, day) => (v >= 5 && placesOn(day, false) === v ? ['Most places', `${v} places in a day`] : undefined), Math.max(0, ...placed.map(l => placesOn(l.day, true))))
  const isHome = (spot: string) => spots.get(spot)!.kind === 'home'
  const outWithPhone = new Set(data.points.filter(p => p.source === 'photo' && !isHome(spotOf.get(p.key)!)).map(p => p.day))
  /** Whether the saves reach through the whole day. */
  const allDay = (l: Line) => {
    const minutes = savesOn.get(l.day)!.map(s => s.at - startOf(l.day)).filter(m => m > AT_HOME.from && m < AT_HOME.to)
    return [...minutes, AT_HOME.to].every((m, i) => m - (minutes[i - 1] ?? AT_HOME.from) <= AT_HOME.apart)
  }
  /**
   * Whether a day was spent at home. When every save was made there, but one was skipped or the steps are missing, nobody
   * knows. Such a day counts as missing, or the next one would be called the first since long before it.
   */
  const atHome = (l: Line) => {
    const steps = l.record?.steps
    if (outWithPhone.has(l.day) || (steps ?? 0) > STEPS_AT_HOME || !savesOn.get(l.day)!.every(s => isHome(s.spot))) return false
    return steps !== undefined && allDay(l) ? true : undefined
  }
  const knownAtHome = kept.flatMap(l => {
    const is = atHome(l)
    return is === undefined ? [] : [{ day: l.day, value: yes(is) }]
  })
  record('home', knownAtHome, GAP.none, v => (v ? ['First whole day at home'] : undefined), Infinity)
  const keptDays = new Set(kept.map(l => l.day))
  // A missing day splits a trip in two, so its length is only known when the days right before and after it are.
  const lengthEnding = new Map(trips.filter(t => keptDays.has(addDays(t.from, -1)) && keptDays.has(addDays(t.to, 1))).map(t => [t.to, lengthOf(t)]))
  // The search for a longer one ends at a trip that could have been longer than it looks.
  const open = new Set(trips.filter(t => !lengthEnding.has(t.to)).map(t => t.to))
  record('trip', kept.filter(l => !open.has(l.day)).map(l => ({ day: l.day, value: lengthEnding.get(l.day) ?? 0 })), GAP.none, v => (v >= 3 ? ['Longest trip', `${v} days away`] : undefined), longestAway(trips, areaOfDay))
  const weekends = kept.filter(l => weekday(l.day) === 6 && keptDays.has(addDays(l.day, -1))).map(l => {
    // Both days belong to one trip then. Two outings with a night at home between them are no weekend away.
    const isAway = trips.some(t => t.from < l.day && t.to >= l.day)
    const [sat, sun] = [areaOfDay.get(addDays(l.day, -1))!, areaOfDay.get(l.day)!]
    return { day: l.day, at: isAway ? 'away' : sat === sun ? sat : '' }
  })
  for (const where of new Set(weekends.map(w => w.at).filter(Boolean))) {
    const city = areas.find(a => a.id === where)
    record('weekend', weekends.map(({ day, at }) => ({ day, value: yes(at === where) })), GAP.weekly, v => (v ? [`First weekend ${city ? (city.named ? `in ${city.name}` : shortName(city)) : 'away'}`] : undefined), Infinity)
  }

  // Words that other shortcuts pass on, such as "sleep", "wake up" and "Car connected".
  const words = Map.groupBy(data.points.filter(p => p.event), p => p.day)
  const nights: (Night & { day: DayKey })[] = []
  const rides: Value[] = []
  /** When someone got up, and when they went to bed in the evening of a day, also where the other word is missing. */
  const mornings = new Map<DayKey, number>()
  const evenings = new Map<DayKey, number>()
  for (const day of [...words.keys()].sort()) {
    const told = momentsOf([-1, 0, 1].flatMap(n => words.get(addDays(day, n)) ?? []), day)
    const night = nightOf(told.nights)
    if (night) nights.push({ day, ...night })
    for (const { title, minute } of told.moments) {
      if (title === 'Woke up' && minute <= LATEST_UP) mornings.set(day, minute)
      if (title !== 'Went to sleep') continue
      // Whoever went to sleep once more got up again later, and nobody knows when.
      if (minute <= LATEST_UP) mornings.delete(day)
      if (minute > LATEST_BED && minute < EVENING) continue
      const [evening, bed] = minute <= LATEST_BED ? [addDays(day, -1), DAY_MINUTES + minute] : [day, minute]
      evenings.set(evening, Math.max(bed, evenings.get(evening) ?? 0))
    }
    const ride = Math.max(0, ...told.moments.filter(m => /^car connected$/i.test(m.title)).map(m => m.lasted ?? 0))
    if (ride) rides.push({ day, value: ride })
  }
  // Only a clear night brings a star, but every word counts against one.
  for (const { day, bed, up } of nights) {
    mornings.set(day, up)
    // Someone who goes to bed at one in the morning ends the evening before.
    evenings.set(addDays(day, -1), DAY_MINUTES + bed)
  }
  const [clearUp, clearBed] = [new Set(nights.map(n => n.day)), new Set(nights.map(n => addDays(n.day, -1)))]
  const inOrder = (found: Map<DayKey, number>, sign: 1 | -1) => [...found].sort(([a], [b]) => a.localeCompare(b)).map(([day, minute]) => ({ day, value: sign * minute }))
  record('early', inOrder(mornings, -1), GAP.words, (v, day) => (clearUp.has(day) && -v >= 120 && -v <= 600 ? ['Earliest wake-up', formatClock(-v)] : undefined))
  record('late', inOrder(evenings, 1), GAP.words, (v, day) => (clearBed.has(day) && v >= 1380 ? ['Latest bedtime', formatClock(v % DAY_MINUTES)] : undefined))
  record('night', nights.map(n => ({ day: n.day, value: n.slept })), GAP.words, v => (v >= 420 ? ['Longest night', formatSpan(v)] : undefined))
  record('ride', rides, GAP.rides, v => (v >= 30 ? ['Longest car ride', formatSpan(v)] : undefined))

  // Only less screen time is worth a word. More would sound like blame.
  const screen = [...Map.groupBy(data.screen.filter(r => r.date <= lastDay), r => r.date)].sort(([a], [b]) => a.localeCompare(b)).map(([day, apps]) => ({ day, seconds: apps.reduce((sum, r) => sum + r.seconds, 0), apps: new Set(apps.map(r => r.app)) }))
  record('screen', screen.map(d => ({ day: d.day, value: -d.seconds })), GAP.none, v => (-v >= 300 ? ['Least screen time', formatDuration(-v)] : undefined))
  const used = new Map<string, number>()
  for (const { apps } of screen) for (const app of apps) used.set(app, (used.get(app) ?? 0) + 1)
  if (screen.length >= LEAST_KNOWN) {
    for (const [app, days] of used) {
      if (days >= screen.length * 0.9) record('without', screen.map(d => ({ day: d.day, value: yes(!d.apps.has(app)) })), GAP.none, v => (v ? [`First day without ${app}`] : undefined), Infinity)
    }
  }

  return new Map([...found].map(([day, kinds]) => {
    // The most steps in a long time are always far more than usual.
    if (kinds.has('steps')) kinds.delete('usual')
    return [day, [...kinds.values()].sort((a, b) => (a.days === b.days ? ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) : b.days - a.days))]
  }))
}
