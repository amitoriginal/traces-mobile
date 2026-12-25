import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { addDays, DAY_MINUTES, formatClock, formatDay } from '@web/data/dates'
import { nameTrip } from '@web/data/db'
import type { DayKey } from '@web/data/types'
import { lengthOf, type Trip } from '@web/stats/cities'
import { lastSeen } from '@web/stats/day'
import { aboutTotal, tellTrip, tripTitle } from '@web/stats/diary'
import { counted, formatCount, formatKm, formatTimes, formatTripDays } from '@web/ui/format'
import { DayMap } from '../map/DayMap'
import { useTraces } from '../traces'
import { Arrow } from '../ui/Calendar'
import { DayRow } from '../ui/DayRow'
import { NameForm } from '../ui/forms'
import { MapPage } from '../ui/MapPage'
import { OpenStop, useOpenStop } from '../ui/OpenStop'
import { Card, Facts, Lines, SmallButton } from '../ui/parts'
import { Replay, useReplay } from '../ui/Replay'
import { Stepper } from '../ui/Stepper'
import { Text } from '../ui/Text'

/** A trip plays in this many steps of a tenth of a second, however long it was. */
const TICKS = 200

/** A whole trip: all its days on one map, which can be replayed, and then each of them. */
export function TripScreen({ trip, onTrip, onBack, onDay }: { trip: Trip; onTrip: (trip: Trip) => void; onBack: () => void; onDay: (day: DayKey) => void }) {
  const { model } = useTraces()
  const story = useMemo(() => tellTrip(model, trip, model.diary()), [model, trip])
  const replay = useReplay(story.length, Math.max(10, Math.round(story.length / TICKS)))
  const [naming, setNaming] = useState(false)
  // Another trip starts afresh.
  const [shown, setShown] = useState(trip.from)
  if (shown !== trip.from) {
    setShown(trip.from)
    replay.moveTo(story.length)
    setNaming(false)
  }

  const { isSample } = model.data
  const at = model.trips.findIndex(t => t.from === trip.from)
  const [before, after] = [model.trips[at - 1], model.trips[at + 1]]
  const route = useMemo(() => ({ day: `trip from ${trip.from}`, route: story.route, stops: story.stops }), [trip.from, story])
  const open = useOpenStop(route)
  const count = lengthOf(trip)
  const where = trip.name ? tripTitle({ from: trip.from, to: trip.to }, model) : undefined
  const facts = [
    story.steps && [formatCount(story.steps.value), aboutTotal('steps', story.steps, count)],
    story.km && [formatKm(story.km.value), aboutTotal('on foot', story.km, count)],
    story.photos > 0 && [formatCount(story.photos), story.photos === 1 ? 'photo' : 'photos'],
  ].filter(f => f !== undefined && f !== false)
  const sayDay = (minute: number) => formatDay(addDays(trip.from, Math.floor(minute / DAY_MINUTES)), { day: 'numeric', month: 'short' })
  const sayTime = (minute: number) => `${formatClock(minute % DAY_MINUTES)} on ${sayDay(minute)}`

  return (
    <MapPage
      map={story.route.length > 0 ? covered => <DayMap story={route} minute={replay.minute} open={open.stop?.spot.id} onStop={open.toggle} covered={covered} still fine /> : undefined}
      onBack={onBack}
      title={(
        <Stepper
          title={formatTripDays(trip, true)}
          before={<Arrow to="left" label="Earlier trip" isEnd={!before} onPress={() => onTrip(before!)} />}
          after={<Arrow to="right" label="Later trip" isEnd={!after} onPress={() => onTrip(after!)} />}
        />
      )}
      panel={(
        <>
          <View style={styles.title}>
            <View style={styles.shrink}>
              <Text look="title">{tripTitle(trip, model)}</Text>
              <Text look="small" tone="soft">{[where, counted(count, 'day')].filter(Boolean).join(' · ')}</Text>
            </View>
            {!isSample && !naming && <SmallButton title={trip.name ? 'Rename' : 'Name this trip'} onPress={() => setNaming(true)} />}
          </View>
          {naming && <NameForm current={trip.name ?? ''} placeholder="Paris, March" label="Name of the trip" onSave={name => nameTrip(trip, name)} onDone={() => setNaming(false)} />}
          <OpenStop open={open} say={(from, to) => formatTimes(from, to, sayDay)} canName={!isSample} />
          <Replay replay={replay} beginning={(story.route[0]?.minute ?? 0) - 30} what="trip" say={sayDay} />
          {replay.minute < story.length && <Text look="note" tone="soft">{lastSeen(story, replay.minute, sayTime)}</Text>}
        </>
      )}
    >
      {facts.length > 0 && <Card><Facts facts={facts} /></Card>}
      <Card title="Day by day"><Lines>{story.days.map(d => <DayRow key={d.day} line={d} onDay={onDay} />)}</Lines></Card>
    </MapPage>
  )
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  shrink: { flexShrink: 1 },
})
