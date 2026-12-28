import { useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { formatDay } from '@web/data/dates'
import { nameSpot, skipPlace } from '@web/data/db'
import { distanceKm } from '@web/data/parse'
import type { DayKey } from '@web/data/types'
import { period } from '@web/stats/daily'
import { tripTitle } from '@web/stats/diary'
import { mapBubbles, type Bubble } from '@web/stats/mapData'
import { unnamedPlaces } from '@web/stats/unnamed'
import { counted, formatTripDays } from '@web/ui/format'
import type { MapHandle } from '../map/BaseMap'
import { DataMap } from '../map/DataMap'
import { MapButton, StreetsQuestion, TiltButton } from '../map/MapParts'
import { useTraces } from '../traces'
import { Arrow } from '../ui/Calendar'
import { NameForm, NotStored } from '../ui/forms'
import { Icon } from '../ui/Icon'
import { MapPage } from '../ui/MapPage'
import { Button, Card } from '../ui/parts'
import { Stage } from '../ui/Stage'
import { Stepper } from '../ui/Stepper'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'

/** Close enough to see single houses and the names of shops. */
const STREET = 16
/** Places with a name show around the one in question, as far as they help to tell where it is. */
const NEARBY_KM = 30

/** A tap so soon after the last place, in milliseconds, was still meant for that one. */
const DOUBLE_TAP = 350

const dateOf = (day: DayKey) => formatDay(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** What the Map says about places without a name, and the way to name them one after the other. */
export function UnnamedCard({ onNaming }: { onNaming: () => void }) {
  const { model, stored: { skipped } } = useTraces()
  const count = useMemo(() => unnamedPlaces(model, skipped).length, [model, skipped])
  if (!count || model.data.isSample) return null
  return (
    <Card title="Places without a name">
      <Text look="small" tone="soft">{count === 1 ? 'One place has' : `${counted(count, 'place')} have`} no name yet. The diary can find a place once it has one.{count > 1 && ' The ones with the most days come first, and you can stop at any time.'}</Text>
      <Button wide title={count === 1 ? 'Name it' : 'Name them'} onPress={onNaming} />
    </Card>
  )
}

/**
 * The places without a name, one after the other on the map, the ones with the most days first. The row is made once. So it
 * doesn't move along under someone's finger, not even when one of them gets its name on its own day.
 */
export function NamePlacesScreen({ onBack, onDay }: { onBack: () => void; onDay: (day: DayKey) => void }) {
  const { model, stored: { skipped } } = useTraces()
  const theme = useTheme()
  const map = useRef<MapHandle>(null)
  const [queue] = useState(() => unnamedPlaces(model, skipped))
  const [at, setAt] = useState(0)
  /** Set once a place was said to need no name. What is still typed there no longer counts then. */
  const [isAside, setAside] = useState(false)
  const here = queue[at]
  const spot = here && (model.spots.get(model.spotOf.get(here.save) ?? '') ?? here.spot)

  // Places with a name stay on the map around it, because what lies next door helps to tell where it is.
  const all = useMemo(() => mapBubbles({ ...model, period: period('all', model.lastDay, model.daysWithData[0] ?? model.lastDay) }, 'time', true), [model])
  const bubbles = useMemo((): Bubble[] => {
    if (!here || !spot) return []
    const { lat, lon, name, named } = here.spot
    const own: Bubble = { id: here.spot.id, kind: 'spot', lat, lon, name: spot.named ? spot.name : name, named: spot.named || named, ownName: spot.named, value: here.days.length, shown: counted(here.days.length, 'day'), days: here.days.length, few: false, lastDay: here.days.at(-1)! }
    return [...all.filter(b => b.named && b.id !== spot.id && distanceKm(b.lat, b.lon, lat, lon) <= NEARBY_KM), own]
  }, [all, here, spot])
  const area = useMemo(() => (here ? [here.spot] : []), [here])
  /** When this place came up. */
  const [cameAt, setCameAt] = useState(-Infinity)
  const [failed, setFailed] = useState(false)
  const move = (to: number) => {
    setCameAt(performance.now())
    setAside(false)
    setFailed(false)
    setAt(to)
  }
  /** The next place has the same buttons in the same spots, so a double tap would answer for it, too, and nobody would notice. */
  const once = (act: () => void) => () => { if (performance.now() - cameAt >= DOUBLE_TAP) act() }

  if (!here || !spot) {
    return (
      <MapPage onBack={onBack} title={<Stepper title="Name places" before={null} after={null} />} panel={(
        <>
          <Text look="head">{queue.length ? 'That was the last one' : 'No place is waiting for a name'}</Text>
          <Text look="small" tone="soft">New places will show up here. You can change a name at any time in the Day or Map tab.</Text>
          <Button main wide title="Done" onPress={onBack} />
        </>
      )}>{null}</MapPage>
    )
  }
  const { days, photos } = here
  const trip = days.length === 1 ? model.tripOf(days[0]!) : undefined
  return (
    <Stage
      whole
      map={covered => <DataMap ref={map} bubbles={bubbles} areas={area} closest={STREET} color={theme.data.places} chosen={here.spot.id} covered={covered} onChoose={() => {}} />}
      top={(
        <>
          <View style={styles.controls}>
            <MapButton label="Back" onPress={onBack}><Icon name="back" size={20} color={theme.ink} /></MapButton>
            <Stepper
              title={`${at + 1} of ${queue.length}`}
              label={`Place ${at + 1} of ${queue.length}`}
              before={<Arrow to="left" label="Place before" isEnd={at === 0} onPress={() => move(at - 1)} />}
              after={<Arrow to="right" label="Next place" onPress={() => move(at + 1)} />}
            />
            <TiltButton />
          </View>
          <StreetsQuestion />
        </>
      )}
      panel={(
        <>
          <Text look="title" accessibilityLiveRegion="polite">{spot.name}</Text>
          <Text look="small" tone="soft">
            {days.length === 1 ? `Once, on ${dateOf(days[0]!)}` : `${counted(days.length, 'day')}, ${formatTripDays({ from: days[0]!, to: days.at(-1)! }, true)}`}
            {photos > 0 && `, with ${counted(photos, 'photo')}`}{trip && `. Trip: ${tripTitle(trip, model)}`}
          </Text>
          <NameForm key={here.spot.id} current={spot.named ? spot.name : ''} currentKind={spot.kind} withKind focus={false} keep={!isAside} onSave={(name, kind) => nameSpot(here.spot, name, kind)} onDone={once(() => move(at + 1))} />
          <View style={styles.choices}>
            <Button title={`Open ${days.length === 1 ? 'that' : 'last'} day`} onPress={() => onDay(days.at(-1)!)} />
            {spot.named
              ? <Button title="Next place" onPress={once(() => move(at + 1))} />
              : (
                <Button title="Needs no name" disabled={isAside} onPress={once(() => {
                  setAside(true)
                  skipPlace(here.spot).then(() => move(at + 1), (error: unknown) => {
                    console.error('That a place needs no name could not be stored', error)
                    setAside(false)
                    setFailed(true)
                  })
                })} />
              )}
          </View>
          {failed && <NotStored />}
        </>
      )}
    />
  )
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
})
