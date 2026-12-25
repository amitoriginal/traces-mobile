import { StyleSheet, View } from 'react-native'
import { formatDay } from '@web/data/dates'
import type { DayKey } from '@web/data/types'
import { Button } from '../ui/parts'
import { Text } from '../ui/Text'

/**
 * The day chosen in a chart, with a button to open it. Opening is a step of its own, because bars are narrower than a fingertip
 * and the first touch often lands on a neighbor. It keeps its height, so nothing jumps while choosing.
 */
export const DayReadout = ({ day, value, place, onOpen }: { day?: DayKey; value?: string; place?: string; onOpen: (day: DayKey) => void }) => (
  <View style={styles.readout}>
    {day ? (
      <>
        <View style={styles.words} accessibilityLiveRegion="polite">
          <Text bold>{value ?? 'No data'}</Text>
          <Text look="small" tone="soft">{formatDay(day, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}{place ? `, ${place}` : ''}</Text>
        </View>
        <Button title="Open day" onPress={() => onOpen(day)} />
      </>
    ) : <Text look="small" tone="soft">Tap a bar to see its day.</Text>}
  </View>
)

const styles = StyleSheet.create({
  readout: { minHeight: 54, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 170 },
})
