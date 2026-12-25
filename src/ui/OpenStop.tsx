import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { nameSpot } from '@web/data/db'
import { kindBeside } from '@web/data/entries'
import { sameStop, type DayStory, type Stop } from '@web/stats/day'
import { listed } from '@web/ui/format'
import { NameForm } from './forms'
import { SmallButton } from './parts'
import { Text } from './Text'

/** Of many visits to one place, only the first ones are told. */
const MOST_VISITS = 3

/** Which number on the map of a day or a trip is open, and whether its form is open too. */
export function useOpenStop({ day, stops }: Pick<DayStory, 'day' | 'stops'>) {
  const [opened, setOpened] = useState<{ day: string; stop: Stop }>()
  // The place whose form is open. Joined with another one, it must not stay open under that.
  const [naming, setNaming] = useState<string>()
  // A step to another day or trip stays on the same page, and there nothing is open yet.
  if (opened && opened.day !== day) setOpened(undefined)
  const stop = opened && sameStop(stops, opened.stop)
  const open = (to?: Stop) => {
    setOpened(to && { day, stop: to })
    setNaming(undefined)
  }
  return {
    stop,
    visits: stops.filter(s => s.spot.id === stop?.spot.id),
    isNaming: stop !== undefined && naming === stop.spot.id,
    setNaming: (is: boolean) => setNaming(is ? stop?.spot.id : undefined),
    /** A second tap on the same number closes it. */
    toggle: (to: Stop) => open(stop?.spot.id === to.spot.id ? undefined : to),
    close: () => open(undefined),
  }
}

/** The place behind a number on the map of a day or a trip: its name, when someone was there, and the way to name it. */
export function OpenStop({ open: { stop, visits, isNaming, setNaming }, say, canName, onNaming }: {
  open: ReturnType<typeof useOpenStop>
  /** How a visit is told, from its first minute to its last one. */
  say: (from: number, to: number) => string
  canName: boolean
  /** Its form opens now. */
  onNaming?: () => void
}) {
  if (!stop) return null
  const { spot } = stop
  const name = () => {
    onNaming?.()
    setNaming(true)
  }
  return (
    <>
      <View style={styles.title}>
        <View accessibilityLiveRegion="polite" style={styles.words}>
          <Text look="title">{spot.name}</Text>
          <Text look="small" tone="soft">{[kindBeside(spot), listed(visits.map(v => say(v.from, v.to)), MOST_VISITS)].filter(Boolean).join(' · ')}</Text>
        </View>
        {canName && !isNaming && <SmallButton title={spot.named ? 'Rename' : 'Name this place'} label={spot.named ? `Rename ${spot.name}` : undefined} onPress={name} />}
      </View>
      {isNaming && <NameForm current={spot.named ? spot.name : ''} currentKind={spot.kind} withKind onSave={(named, kind) => nameSpot(spot, named, kind)} onDone={() => setNaming(false)} />}
    </>
  )
}

const styles = StyleSheet.create({
  title: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  words: { flexShrink: 1 },
})
