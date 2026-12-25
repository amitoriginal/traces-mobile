import { Image, StyleSheet, View } from 'react-native'
import { useTraces } from '../traces'
import { Card } from './parts'
import { Text } from './Text'
import icon from '../../assets/splash.png'

/** Says that none of this is real, as long as there is nothing of the person's own. */
export function SampleNotice({ inData = false }: { inData?: boolean }) {
  const { model } = useTraces()
  if (!model.data.isSample) return null
  return (
    <Card>
      <View style={styles.row}>
        <Image source={icon} style={styles.icon} accessibilityElementsHidden importantForAccessibility="no" />
        <View style={styles.grow}>
          <Text><Text bold>Traces</Text>, where the days go.</Text>
          <Text look="small" tone="soft">These are the days of a made-up person. {inData ? 'Your own replace them as soon as there are any.' : 'Begin with your own in the Data tab.'}</Text>
        </View>
      </View>
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  grow: { flex: 1, gap: 2 },
  icon: { width: 46, height: 46 },
})
