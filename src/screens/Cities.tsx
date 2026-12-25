import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { addDays, DAY_MINUTES, formatClock, formatDay, isWeekend } from '@web/data/dates'
import { chooseHome } from '@web/data/db'
import { KIND_TIME, KINDS } from '@web/data/entries'
import type { DayKey } from '@web/data/types'
import type { Model } from '@web/model'
import { areaList, inSentence, type Area } from '@web/stats/areas'
import { journeysBetween, minutesByKind, minutesPer, partsOf, partsWithin, photosOn, savesOf, startOf, stretchesOf, typicalDay, usualJourney, weekendCity, weeksOf, wholeDays, type Journey, type Part, type TypicalPart, type Whereabouts } from '@web/stats/cities'
import { mean, type DayValue } from '@web/stats/daily'
import { counted, formatCount, formatDuration, formatSpan, listed } from '@web/ui/format'
import { ChartCard } from '../charts/ChartCard'
import { colorOfPlace, Hours, WeekDays, WeekLines } from '../charts/WeekStrips'
import { Arrow } from '../ui/Calendar'
import { Button, Card, Empty, Facts, Lines, LinkRow, Split, Track } from '../ui/parts'
import { Pick } from '../ui/Pick'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'

/** A year of lines still fits on a phone. */
const MOST_WEEKS = 53
const MOST_JOURNEYS = 5
/** The same limit as for the findings in Trends. */
const FEW_DAYS = 10
/** Places after the third would only make a typical day harder to read. */
const SHADES = ['ff', 'a6', '66', '33']

interface City { area: Area; color: string; days: DayKey[] }

const daysIn = (cities: City[]) => listed(cities.map(({ area, days }) => `${days.length} in ${inSentence(area)}${days.length < FEW_DAYS ? ' (too few to rely on)' : ''}`))

/** An average, and how many days it comes from. Not every day has every measure. */
interface Average { value: number; days: number }
interface Measure { title: string; cities: City[]; value: (days: DayKey[]) => Average | undefined; show: (value: number) => string }

/** Whether a measure is known in two cities at least. With one there is nothing to compare. */
const canCompare = ({ cities, value }: Pick<Measure, 'cities' | 'value'>) => cities.filter(c => value(c.days)).length > 1

/** One measure in each city that has it, as bars of the same scale. */
function Versus({ title, cities, value, show }: Measure) {
  if (!canCompare({ cities, value })) return null
  const rows = cities.flatMap(c => {
    const found = value(c.days)
    return found ? [{ ...c, value: found.value, few: found.days < FEW_DAYS && found.days < c.days.length ? found.days : undefined }] : []
  })
  const most = Math.max(...rows.map(r => r.value))
  return (
    <View style={styles.part}>
      <Text look="small" bold>{title}</Text>
      {rows.map(r => (
        <View key={r.area.id} style={styles.bar} accessible accessibilityLabel={`${title}, ${r.area.name}: ${show(r.value)}${r.few ? `, from only ${counted(r.few, 'day')}` : ''}`}>
          <Split left={`${r.area.name}${r.few ? ` from only ${counted(r.few, 'day')}` : ''}`} right={show(r.value)} />
          <Track share={most ? r.value / most : 0} color={r.color} />
        </View>
      ))}
    </View>
  )
}

/** When a place is usual, in words. The night belongs together, although it stands at both ends of the day. */
function usualTimes(parts: TypicalPart[]) {
  const [first, last] = [parts[0]!, parts.at(-1)!]
  if (first.from === 0 && first.to === DAY_MINUTES) return 'all day'
  const overnight = first.from === 0 && last.to === DAY_MINUTES
  const times = (overnight ? parts.slice(1, -1) : parts).map(p => (p.from === 0 ? `until ${formatClock(p.to)}` : p.to === DAY_MINUTES ? `from ${formatClock(p.from)}` : `${formatClock(p.from)} to ${formatClock(p.to)}`))
  return [overnight && `until ${formatClock(first.to)} and from ${formatClock(last.from)}`, ...times].filter(Boolean).join(', ')
}

/** A day as colored places, with the same in words below. */
function TypicalDay({ city, parts, nameOf }: { city: City; parts: TypicalPart[]; nameOf: (spot: string) => string }) {
  const theme = useTheme()
  if (!parts.some(p => p.spot)) return null
  const usual = [...Map.groupBy(parts.filter(p => p.spot), p => p.spot!)]
  const length = (of: TypicalPart[]) => of.reduce((sum, p) => sum + p.to - p.from, 0)
  usual.sort((a, b) => length(b[1]) - length(a[1]))
  const shade = (spot: string) => `${city.color}${SHADES[Math.min(usual.findIndex(([id]) => id === spot), SHADES.length - 1)]}`
  return (
    <View style={styles.part}>
      <Text look="small" bold>{city.area.name}</Text>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.strip, { backgroundColor: theme.wash }]}>
          {parts.filter(p => p.spot).map(p => <View key={p.from} style={[styles.piece, { left: `${(p.from / DAY_MINUTES) * 100}%`, width: `${((p.to - p.from) / DAY_MINUTES) * 100}%`, backgroundColor: shade(p.spot!) }]} />)}
        </View>
        <Hours />
      </View>
      {usual.map(([spot, of]) => (
        <View key={spot} style={styles.key}>
          <View style={[styles.square, { backgroundColor: shade(spot) }]} />
          <Text look="small" style={styles.grow}><Text look="small" bold>{nameOf(spot)}:</Text> {usualTimes(of)}</Text>
        </View>
      ))}
    </View>
  )
}

function Direction({ to, journeys }: { to: Area; journeys: Journey[] }) {
  const usual = usualJourney(journeys)
  if (usual?.weekday === undefined) return null
  return <Split left={`To ${inSentence(to)}`} right={`${usual.share >= 0.5 ? 'usually' : 'most often'} ${formatDay(addDays('2024-01-01', usual.weekday), { weekday: 'long' })}, ${formatClock(Math.round(usual.left / 5) * 5)}`} />
}

/** A life between two cities: every week in colors, both cities side by side, and the way between them. */
export function Cities({ model, onDay }: { model: Model; onDay: (day: DayKey) => void }) {
  const theme = useTheme()
  const [picked, setPicked] = useState<DayKey>()
  const { data, period: p, areas, areaOfDay, areaOfSave, spots, spotOf, home, city, third, homeChosen, lastPlaceDay, steps, screen, daysWithData, marked, trips } = model
  const saves = useMemo(() => savesOf(data.points, areaOfSave, spotOf), [data, areaOfSave, spotOf])
  const journeys = useMemo(() => (home && city ? journeysBetween(saves, home.id, city.id) : []), [saves, home, city])
  const ids = useMemo(() => ({ home: home?.id ?? '', city: city?.id, third: third?.id }), [home, city, third])
  const parts = useMemo(() => partsOf(stretchesOf(saves, 'area'), journeys, ids), [saves, journeys, ids])
  const allWeeks = useMemo(() => weeksOf({ ...p, to: lastPlaceDay }, saves), [p, lastPlaceDay, saves])
  const weeks = useMemo(() => allWeeks.slice(0, MOST_WEEKS), [allWeeks])
  const typical = useMemo(() => new Map([home, city, third].filter(a => a !== undefined).map(a => [a.id, typicalDay(saves, a.id, p.from, lastPlaceDay)])), [home, city, third, saves, p, lastPlaceDay])
  const dayKeys = useMemo(() => new Set(daysWithData), [daysWithData])
  // Time at a kind of place, such as work, counts between two saves at a place of that kind.
  const atSpots = useMemo(() => stretchesOf(saves, 'spot'), [saves])
  const kinds = useMemo(() => KINDS.filter(k => [...spots.values()].some(s => s.kind === k)), [spots])

  if (!home || !weeks.length) return <Card title="Your weeks"><Empty what="places" /></Card>

  // Opens on the newest week that is over, because the current one is mostly empty.
  const week = picked && weeks.includes(picked) ? picked : weeks.find(w => addDays(w, 6) <= lastPlaceDay) ?? weeks[0]!
  const at = weeks.indexOf(week)
  const inWeek = (monday: DayKey) => partsWithin(parts, startOf(monday), startOf(addDays(monday, 7)))
  const placeName = (id?: string) => areas.find(a => a.id === id)?.name ?? ''
  const nameOfPart = (part: Part) => (part.where === 'way' ? 'On the way' : placeName(part.place))
  const names: Record<Whereabouts, string | undefined> = { home: home.name, city: city?.name, third: third?.name, way: 'On the way', elsewhere: 'Elsewhere' }
  // A key only for what these weeks contain. The two main cities are always there, because everything else is about them.
  const inView = new Set(partsWithin(parts, startOf(weeks.at(-1)!), startOf(addDays(weeks[0]!, 7))).map(part => part.where))
  const shown = (['home', 'city', 'third', 'way', 'elsewhere'] as const).filter(w => names[w] && (w === 'home' || w === 'city' || inView.has(w)))
  const known = minutesPer(inWeek(week))
  // Places without a color of their own are at least named in the week they belong to.
  const elsewhere = areaList(inWeek(week).filter(part => part.where === 'elsewhere').flatMap(part => areas.find(a => a.id === part.place) ?? []))

  // Marked days, such as a sick day, would blur what a city is usually like, so they are left out too.
  const cityOf = (area: Area, color: string): City => ({ area, color, days: wholeDays(areaOfDay, saves, journeys, ids, area.id, p.from, model.lastDay).filter(day => !marked.has(day)) })
  const both = [cityOf(home, theme.data.home), ...(city ? [cityOf(city, theme.data.city)] : [])]
  // An average of a few days would say more about one trip than about a city, so the third one waits for enough of them.
  const visited = third && cityOf(third, theme.data.third)
  const cities = visited && visited.days.length >= FEW_DAYS ? [...both, visited] : both
  const average = (rows: DayValue[]) => (days: DayKey[]): Average | undefined => {
    const wanted = new Set(days)
    const values = rows.filter(r => wanted.has(r.date)).map(r => r.value)
    return values.length ? { value: mean(values), days: values.length } : undefined
  }
  const photosAWeek = (days: DayKey[]): Average | undefined => {
    const counts = photosOn(days, data.points)
    return counts.length ? { value: mean(counts.map(c => c.value)) * 7, days: counts.length } : undefined
  }

  // Weekends in one city and weekdays in the other cannot be told apart, so weekdays in both are shown on their own.
  const areasHere = new Map([...areaOfDay].filter(([day]) => day >= p.from && day <= model.lastDay))
  const atWeekend = city && [home, city].find(a => a.id === weekendCity(areasHere, home.id, city.id))
  const onWeekdays = both.map(c => ({ ...c, days: c.days.filter(day => !isWeekend(day)) }))
  const weekdaysThere = onWeekdays.find(c => c.area === atWeekend)?.days.length ?? 0

  // A camera with a wrong clock can put journeys in the future.
  const recent = journeys.filter(j => j.left.day >= p.from && j.arrived.day <= lastPlaceDay).reverse()
  const usual = usualJourney(recent)
  const unnamed = [...new Set(cities.flatMap(c => typical.get(c.area.id)!.flatMap(part => part.spot ?? [])))].filter(id => !spots.get(id)!.named)
  const nameOf = (id: string) => (unnamed.includes(id) ? `Place ${unnamed.indexOf(id) + 1}` : spots.get(id)!.name)
  const onWeekdaysToo: Measure = { title: 'Steps on weekdays', cities: onWeekdays, value: average(steps), show: formatCount }
  const measures: Measure[] = [
    { title: 'Steps a day', cities, value: average(steps), show: formatCount },
    { title: 'Screen time a day', cities, value: average(screen), show: formatDuration },
    { title: 'Photos a week', cities, value: photosAWeek, show: formatCount },
  ].filter(canCompare)
  const hasTypicalDay = cities.some(c => typical.get(c.area.id)!.some(part => part.spot))
  // What stays away until there is something to show, and what it takes.
  const missing = [
    !city && 'With saves in a second city, both are compared here.',
    city && !measures.length && 'Both cities side by side need whole days in each of them, with places saved throughout the day, and with steps, screen time or photos.',
    !hasTypicalDay && 'A typical day needs a few days with saves at the same hours.',
    city && !recent.length && 'Journeys need a save in both cities, less than 18 hours apart, with no long stop on the way.',
  ].filter(text => typeof text === 'string')
  const shortDay = (day: DayKey) => formatDay(day, { day: 'numeric', month: 'short' })
  const totals = (monday: DayKey) => minutesPer(inWeek(monday))
  /** Without a single save in a week, nothing is known about it, and that is not zero. */
  const say = (monday: DayKey, minutes: number) => (inWeek(monday).length ? formatSpan(minutes) : '–')
  const byKind = (monday: DayKey) => minutesByKind(atSpots, spot => spots.get(spot)?.kind, startOf(monday), startOf(addDays(monday, 7)))
  const kindsThisWeek = byKind(week)
  const tripSpan = (from: DayKey, to: DayKey) => (from === to ? `on ${shortDay(from)}` : `from ${shortDay(from)} to ${shortDay(to)}`)
  const namedTrips = trips.filter(t => t.name && t.from <= addDays(week, 6) && t.to >= week)
  const markedHere = [...marked.keys()].some(day => day >= p.from && day <= model.lastDay)
  const key = (id: string, name: string, minutes: number, color?: string, thin = false) => (
    <View key={id} style={styles.known} accessible accessibilityLabel={`${name}, ${say(week, minutes)}`}>
      {color !== undefined && <View style={[styles.square, thin && styles.line, { backgroundColor: color }]} />}
      <Text look="small" style={styles.grow}>{name}</Text>
      <Text look="small" bold>{say(week, minutes)}</Text>
    </View>
  )

  return (
    <>
      {city && !homeChosen && !data.isSample && (
        <Card title="Which city is home?" note="Until you choose, it is the one with the most days.">
          <View style={styles.choices}>{[home, city, ...(third ? [third] : [])].map(a => <Button key={a.id} title={a.name} onPress={() => { void chooseHome(a) }} />)}</View>
        </Card>
      )}

      <ChartCard
        title="Your weeks"
        table={{
          head: ['Week of', ...shown.map(w => names[w]!), ...kinds.map(k => KIND_TIME[k])],
          rows: weeks.map(w => [shortDay(w), ...shown.map(place => say(w, totals(w)[place])), ...kinds.map(k => say(w, byKind(w).get(k) ?? 0))]),
        }}
        note={`The time between two saves in the same city counts for that city, and the same goes for kinds of places. Where saves are missing, it stays empty.${allWeeks.length > MOST_WEEKS ? ` These are the newest ${MOST_WEEKS} weeks.` : ''}${kinds.length || data.isSample ? '' : ' Give a place a kind, such as work, when you name it, and its hours show up here.'}`}
      >
        <WeekLines weeks={weeks} parts={parts} chosen={week} onChoose={setPicked} />
        <View style={styles.head}>
          <Arrow to="left" label="Earlier week" isEnd={!weeks[at + 1]} onPress={() => setPicked(weeks[at + 1])} />
          <Text bold accessibilityLiveRegion="polite" style={styles.shrink}>{shortDay(week)} to {shortDay(addDays(week, 6))}</Text>
          <Arrow to="right" label="Later week" isEnd={!weeks[at - 1]} onPress={() => setPicked(weeks[at - 1])} />
        </View>
        <WeekDays week={week} parts={parts} nameOf={nameOfPart} onOpen={onDay} hasDay={day => dayKeys.has(day)} />
        <View style={styles.keys}>{shown.map(w => key(w, (w === 'elsewhere' && elsewhere) || names[w]!, known[w], colorOfPlace(theme, w), w === 'way'))}</View>
        {kinds.length > 0 && <View style={styles.keys}>{kinds.map(k => key(k, KIND_TIME[k], kindsThisWeek.get(k) ?? 0))}</View>}
        {namedTrips.map(t => <Text key={t.from} look="small">Trip {tripSpan(t.from, t.to)}: <Text look="small" bold>{t.name}</Text></Text>)}
      </ChartCard>

      {city && measures.length > 0 && (
        <Card title="Side by side">
          <Text look="small" tone="soft">
            Averages of whole days: {daysIn(cities)}. Days with a journey belong to both cities and are left out{markedHere && ', and so are the days you marked'}.
            {cities === both && !!visited?.days.length && ` With only ${counted(visited.days.length, 'whole day')} in this period, ${inSentence(visited.area)} is not compared.`}
          </Text>
          {measures.map(m => <Versus key={m.title} {...m} />)}
          {atWeekend && (!weekdaysThere || canCompare(onWeekdaysToo)) && (
            <View style={[styles.aside, { borderTopColor: theme.line }]}>
              <Text look="small" bold>Is it the city or the weekend?</Text>
              {weekdaysThere ? (
                <>
                  <Text look="small" tone="soft">You spend most weekends in {inSentence(atWeekend)}. These are only the weekdays: {daysIn(onWeekdays)}.</Text>
                  <Versus {...onWeekdaysToo} />
                </>
              ) : <Text look="small" tone="soft">You spend most weekends in {inSentence(atWeekend)}, and there was no whole weekday there in this period. So the city and the weekend cannot be told apart.</Text>}
            </View>
          )}
        </Card>
      )}

      {hasTypicalDay && (
        <Card title="A typical day" note={`Where you are on at least half of the days. At other times it changes from day to day.${unnamed.length ? ' Name your places in the Day or Map tab to see their names here.' : ''}`}>
          {cities.map(c => <TypicalDay key={c.area.id} city={c} parts={typical.get(c.area.id)!} nameOf={nameOf} />)}
        </Card>
      )}

      {city && recent.length > 0 && (
        <Card title={`Between ${inSentence(home)} and ${inSentence(city)}`} note="Counted from the last save in one city to the first in the other, so the real journey can be shorter. With a save when you leave and when you arrive, it is exact.">
          <Facts facts={[...(usual ? [[formatSpan(usual.minutes), 'usual journey']] : []), [formatSpan(recent.reduce((sum, j) => sum + j.minutes, 0)), `on the way, in ${recent.length} ${recent.length === 1 ? 'journey' : 'journeys'}`]]} />
          {usual && [home, city].map(to => <Direction key={to.id} to={to} journeys={recent.filter(j => j.to === to.id)} />)}
          <Text look="small" bold style={styles.recent}>Recent journeys</Text>
          <Lines>
            {recent.slice(0, MOST_JOURNEYS).map(j => (
              <LinkRow key={j.left.at} strong={false} title={`${formatDay(j.left.day, { weekday: 'short', day: 'numeric', month: 'short' })}, to ${inSentence(j.to === home.id ? home : city)}`} detail={`${formatSpan(j.minutes)}, ${formatClock(j.left.at % DAY_MINUTES)} to ${formatClock(j.arrived.at % DAY_MINUTES)}`} onPress={() => onDay(j.left.day)} />
            ))}
          </Lines>
        </Card>
      )}

      {missing.length > 0 && <Card title="With more saves">{missing.map(text => <Text key={text} look="small" tone="soft">{text}</Text>)}</Card>}

      {homeChosen && !data.isSample && (
        <Card title="Home city" note="Decides what counts as a trip, how far from home you were, and what the Overview compares.">
          <View style={styles.head}>
            <Text>Home</Text>
            <Pick label="Home city" value={home.id} options={areas.slice(0, 12).map((a): [string, string] => [a.id, a.name])} onChange={id => { void chooseHome(areas.find(a => a.id === id)!) }} />
          </View>
        </Card>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
  part: { gap: 8, marginTop: 6 },
  bar: { gap: 5 },
  strip: { height: 20, borderRadius: 5, overflow: 'hidden' },
  piece: { position: 'absolute', top: 0, bottom: 0 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  square: { width: 12, height: 12, borderRadius: 3 },
  line: { height: 4, borderRadius: 2 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, rowGap: 6 },
  known: { flexDirection: 'row', alignItems: 'center', gap: 8, flexGrow: 1, flexBasis: '42%' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  aside: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 6 },
  recent: { marginTop: 6 },
})
