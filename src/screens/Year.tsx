import { useMemo, useRef, useState } from 'react'
import { formatDay } from '@web/data/dates'
import type { DayKey } from '@web/data/types'
import type { Trip } from '@web/stats/cities'
import { period, type Range } from '@web/stats/daily'
import { aboutTotal, yearsOf, type PlaceRef } from '@web/stats/diary'
import { mapBubbles } from '@web/stats/mapData'
import { tellYear } from '@web/stats/year'
import { counted, formatCount, formatKm, formatTripDays } from '@web/ui/format'
import type { MapHandle } from '../map/BaseMap'
import { DataMap } from '../map/DataMap'
import { useTraces } from '../traces'
import { Arrow } from '../ui/Calendar'
import { DayRow } from '../ui/DayRow'
import { MapPage } from '../ui/MapPage'
import { Button, Card, Facts, Lines, LinkRow, NamedBars } from '../ui/parts'
import { Stepper } from '../ui/Stepper'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { TripRows } from '../ui/TripRows'

/** Of more areas than this, the ones with the fewest days are only counted. */
const MOST_AREAS = 6
const MOST_FIRSTS = 8

const dateOf = (day: DayKey) => formatDay(day, { weekday: 'short', day: 'numeric', month: 'short' })

/** A calendar year: its places on a map, what it adds up to, its most, its trips and its first times. */
export function YearScreen({ year, onYear, onBack, onDay, onTrip, onPlace }: { year: string; onYear: (year: string) => void; onBack: () => void; onDay: (day: DayKey) => void; onTrip: (trip: Trip) => void; onPlace: (place: PlaceRef) => void }) {
  const { model, today } = useTraces()
  const theme = useTheme()
  const diary = model.diary()
  const years = yearsOf(model.daysWithData)
  const story = useMemo(() => tellYear(model, year, diary, today), [model, year, diary, today])
  const places = useMemo(() => mapBubbles({ ...model, period: period(year as Range, model.lastDay, model.lastDay) }, 'time', false), [model, year])
  const map = useRef<MapHandle>(null)
  const [area, setArea] = useState<string>()
  const [allStars, setAllStars] = useState(false)
  const [allFirsts, setAllFirsts] = useState(false)
  const step = (to: string) => {
    setArea(undefined)
    setAllStars(false)
    setAllFirsts(false)
    onYear(to)
  }

  const at = years.indexOf(year)
  const [before, after] = [years[at + 1], years[at - 1]]
  const chosen = places.find(p => p.id === area)
  const facts = [
    story.steps && [formatCount(story.steps.value), aboutTotal('steps', story.steps, story.length)],
    story.km && [formatKm(story.km.value), aboutTotal('on foot', story.km, story.length)],
    story.photos > 0 && [formatCount(story.photos), story.photos === 1 ? 'photo' : 'photos'],
    story.away > 0 && [formatCount(story.away), story.away === 1 ? 'day away' : 'days away'],
  ].filter(f => f !== undefined && f !== false)
  const withPlace = story.areas.reduce((sum, a) => sum + a.days, 0)
  const special = allStars ? story.special : story.top
  const firsts = allFirsts ? story.firsts : story.firsts.slice(0, MOST_FIRSTS)
  const [main, others] = [story.areas.slice(0, MOST_AREAS), story.areas.slice(MOST_AREAS)]
  const bars = main.map(({ area: a, days }) => ({ id: a.id, name: a.name, value: days, shown: counted(days, 'day') }))
  if (others.length) {
    const days = others.reduce((sum, a) => sum + a.days, 0)
    bars.push({ id: 'others', name: counted(others.length, 'other area'), value: days, shown: counted(days, 'day') })
  }

  return (
    <MapPage
      map={places.length > 0 ? covered => <DataMap ref={map} bubbles={places} areas={places} color={theme.data.places} chosen={chosen?.id} covered={covered} still onChoose={b => setArea(b?.id)} /> : undefined}
      onBack={onBack}
      title={<Stepper title={year} label={`The year ${year}`} before={<Arrow to="left" label="Earlier year" isEnd={!before} onPress={() => step(before!)} />} after={<Arrow to="right" label="Later year" isEnd={!after} onPress={() => step(after!)} />} />}
      panel={chosen ? (
        <>
          <Text look="title">{chosen.name}</Text>
          <Text look="small" tone="soft">{chosen.shown} in {year}</Text>
          <Button wide title="See all days here" onPress={() => onPlace(chosen)} />
        </>
      ) : (
        <>
          {/* Without any place, nobody knows whether there were trips. */}
          {withPlace > 0 && <Text look="head">{story.trips.length ? counted(story.trips.length, 'trip') : 'No trips'}, {counted(places.length, 'area')}</Text>}
          <Text look="small" tone="soft">{withPlace ? `Places are known for ${withPlace === story.length ? 'every day' : `${formatCount(withPlace)} of ${formatCount(story.length)} days`}. Tap a circle for details.` : 'No places are known for this year.'}</Text>
        </>
      )}
    >
      {facts.length > 0 && <Card><Facts facts={facts} /></Card>}
      {story.trips.length > 0 && <Card title="Trips"><TripRows trips={story.trips} diary={diary} model={model} onTrip={onTrip} /></Card>}
      {story.most.length > 0 && (
        <Card title={`Highlights of ${year}`}>
          <Lines>{story.most.map(m => <LinkRow key={m.what} title={m.what} detail={`${m.much}, ${m.trip ? formatTripDays(m.trip) : dateOf(m.day)}`} onPress={() => (m.trip ? onTrip(m.trip) : onDay(m.day))} />)}</Lines>
        </Card>
      )}
      {story.special.length > 0 && (
        <Card title="Days that stood out">
          <Lines>{special.map(d => <DayRow key={d.day} line={d} withMonth onDay={onDay} />)}</Lines>
          {story.special.length > story.top.length && <Button wide title={allStars ? `Show only ${story.top.length}` : `Show all ${story.special.length} days with a star`} onPress={() => setAllStars(!allStars)} />}
        </Card>
      )}
      {story.firsts.length > 0 && (
        <Card title="New in Traces" note="Places without any earlier day in Traces. You may have been there before.">
          <Lines>{firsts.map(f => <LinkRow key={f.day} title={f.names.charAt(0).toUpperCase() + f.names.slice(1)} detail={dateOf(f.day)} onPress={() => onDay(f.day)} />)}</Lines>
          {story.firsts.length > MOST_FIRSTS && <Button wide title={allFirsts ? `Show only ${MOST_FIRSTS}` : `Show all ${story.firsts.length}`} onPress={() => setAllFirsts(!allFirsts)} />}
        </Card>
      )}
      {bars.length > 0 && <Card title="Where the days went" note="Each day counts for the area where most of it was spent, as far as saves and photos tell."><NamedBars bars={bars} color={theme.data.places} /></Card>}
    </MapPage>
  )
}
