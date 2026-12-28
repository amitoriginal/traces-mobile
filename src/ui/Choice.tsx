import SegmentedControl from '@expo/ui/community/segmented-control'
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Press } from './Press'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

/** From this size of text on, words would break apart in Android's row of buttons. On an iPhone, the text in it stays as it is. */
const LARGE = 1.3

/** A row of choices where one is always selected, drawn by the phone. With large text, as many rows as the words need. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: Record<T, string>; value: T; onChange: (value: T) => void }) {
  const theme = useTheme()
  const { fontScale } = useWindowDimensions()
  const keys = Object.keys(options) as T[]
  if (Platform.OS === 'android' && fontScale > LARGE) {
    return (
      <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.rows}>
        {keys.map(key => (
          <Press key={key} onPress={() => { if (key !== value) onChange(key) }} accessibilityRole="tab" accessibilityState={{ selected: key === value }} round={100} style={[styles.chip, { backgroundColor: key === value ? theme.tint : theme.wash }]}>
            <Text look="small" bold style={{ color: key === value ? theme.onTint : theme.onWash }}>{options[key]}</Text>
          </Press>
        ))}
      </View>
    )
  }
  return (
    <SegmentedControl
      key={theme.mode}
      values={keys.map(key => options[key])}
      selectedIndex={keys.indexOf(value)}
      onChange={({ nativeEvent }) => { const next = keys[nativeEvent.selectedSegmentIndex]; if (next !== undefined && next !== value) onChange(next) }}
      accessibilityLabel={label}
      style={{ height: TOUCH }}
    />
  )
}

const styles = StyleSheet.create({
  rows: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 48, paddingHorizontal: 14, justifyContent: 'center' },
})
