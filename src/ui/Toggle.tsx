import { Platform, StyleSheet, Switch, View } from 'react-native'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

/** The phone's own switch, with what it switches at its left. */
export function Toggle({ label, detail, on, disabled, onChange }: { label: string; detail?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const theme = useTheme()
  return (
    <View style={styles.row}>
      <View style={styles.words}>
        <Text>{label}</Text>
        {detail ? <Text look="small" tone="soft">{detail}</Text> : null}
      </View>
      <Switch value={on} disabled={disabled} onValueChange={onChange} accessibilityLabel={[label, detail].filter(Boolean).join('. ')} {...(Platform.OS === 'ios' ? { trackColor: { true: theme.data.places } } : { trackColor: { true: theme.tint, false: theme.line }, thumbColor: on ? theme.onTint : theme.soft })} />
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: TOUCH },
  words: { flex: 1, gap: 1 },
})
