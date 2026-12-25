import { useMemo, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { addDays, DAY_MINUTES, formatClock, formatDay } from '@web/data/dates'
import { nameTrip } from '@web/data/db'
import type { DayKey } from '@web/data/types'
import { lengthOf, type Trip } from '@web/stats/cities'
import { lastSeen } from '@web/stats/day'
import { aboutTotal, tellTrip, tripTitle } from '@web/stats/diary'
import { counted, formatCount, formatKm, formatTripDays } from '@web/ui/format'
import type { MapHandle } from '../map/BaseMap'
import { DayMap } from '../map/DayMap'
import { MapButton, StreetsQuestion, TiltButton } from '../map/MapParts'
import { useTraces } from '../traces'
import { Arrow } from '../ui/Calendar'
import { DayRow } from '../ui/DayRow'
import { NameForm } from '../ui/forms'
import { Icon } from '../ui/Icon'
import { cardsBelow } from '../ui/Page'
import { Card, Facts, Lines, SmallButton } from '../ui/parts'
import { Replay, useReplay } from '../ui/Replay'
import { Stage } from '../ui/Stage'
import { Stepper } from '../ui/Stepper'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'

/** A trip plays in this many steps of a tenth of a second, however long it was. */
const TICKS = 200

/** A whole trip: all its days on one map, which can be replayed, and then each of them. */
export function TripScreen({ trip, onTrip, onBack, onDay }: { trip: Trip; onTrip: (trip: Trip) => void; onBack: () => void; onDay: (day: DayKey) => void }) {
  const { model } = useTraces()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const story = useMemo(() => tellTrip(model, trip, model.diary()), [model, trip])
  const replay = useReplay(story.length, Math.max(10, Math.round(story.length / TICKS)))
  const map = useRef<MapHandle>(null)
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
  const count = lengthOf(trip)
  const where = trip.name ? tripTitle({ from: trip.from, to: trip.to }, model) : undefined
  const facts = [
    story.steps && [formatCount(story.steps.value), aboutTotal('steps', story.steps, count)],
    story.km && [formatKm(story.km.value), aboutTotal('on foot', story.km, count)],
    story.photos > 0 && [formatCount(story.photos), story.photos === 1 ? 'photo' : 'photos'],
  ].filter(f => f !== undefined && f !== false)
  const sayDay = (minute: number) => formatDay(addDays(trip.from, Math.floor(minute / DAY_MINUTES)), { day: 'numeric', month: 'short' })
  const sayTime = (minute: number) => `${formatClock(minute % DAY_MINUTES)} on ${sayDay(minute)}`

  const controls = (
    <>
      <View style={styles.controls}>
        <MapButton label="Back" onPress={onBack}><Icon name="back" size={20} color={theme.ink} /></MapButton>
        <Stepper
          title={formatTripDays(trip, true)}
          before={<Arrow to="left" label="Earlier trip" isEnd={!before} onPress={() => onTrip(before!)} />}
          after={<Arrow to="right" label="Later trip" isEnd={!after} onPress={() => onTrip(after!)} />}
        />
        {story.route.length > 0 && <TiltButton />}
      </View>
      {story.route.length > 0 && <StreetsQuestion />}
    </>
  )
  const panel = (
    <>
      <View style={styles.title}>
        <View style={styles.shrink}>
          <Text look="title">{tripTitle(trip, model)}</Text>
          <Text look="small" tone="soft">{[where, counted(count, 'day')].filter(Boolean).join(' · ')}</Text>
        </View>
        {!isSample && !naming && <SmallButton title={trip.name ? 'Rename' : 'Name this trip'} onPress={() => setNaming(true)} />}
      </View>
      {naming && <NameForm current={trip.name ?? ''} placeholder="Paris, March" label="Name of the trip" onSave={name => nameTrip(trip, name)} onDone={() => setNaming(false)} />}
      <Replay replay={replay} beginning={(story.route[0]?.minute ?? 0) - 30} what="trip" say={sayDay} />
      {replay.minute < story.length && <Text look="note" tone="soft">{lastSeen(story, replay.minute, sayTime)}</Text>}
    </>
  )
  return (
    <ScrollView contentInsetAdjustmentBehavior="never" automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" style={{ backgroundColor: theme.page }} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
      {story.route.length > 0
        ? <Stage map={covered => <DayMap ref={map} story={route} minute={replay.minute} covered={covered} still fine />} top={controls} panel={panel} />
        : <View style={[cardsBelow, { paddingTop: insets.top + 8 }]}>{controls}<Card>{panel}</Card></View>}
      <View style={cardsBelow}>
        {facts.length > 0 && <Card><Facts facts={facts} /></Card>}
        <Card title="Day by day"><Lines>{story.days.map(d => <DayRow key={d.day} line={d} onDay={onDay} />)}</Lines></Card>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  shrink: { flexShrink: 1 },
})
