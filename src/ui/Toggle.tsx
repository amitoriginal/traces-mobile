import { Platform, StyleSheet, Switch, View } from 'react-native'
import { Press } from './Press'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

/**
 * The phone's own switch, with what it switches at its left. The words can be tapped as well, and a screen reader finds one switch
 * and not three things. The switch itself keeps its own touch, because on an iPhone it can also be pushed over.
 */
export function Toggle({ label, detail, on, disabled = false, onChange }: { label: string; detail?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const theme = useTheme()
  return (
    <Press onPress={() => onChange(!on)} disabled={disabled} accessibilityRole="switch" accessibilityLabel={[label, detail].filter(Boolean).join('. ')} accessibilityState={{ checked: on }} style={styles.row}>
      <View style={styles.words}>
        <Text>{label}</Text>
        {detail ? <Text look="small" tone="soft">{detail}</Text> : null}
      </View>
      <Switch
        value={on}
        disabled={disabled}
        onValueChange={onChange}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        {...(Platform.OS === 'ios' ? { trackColor: { true: theme.data.places } } : { trackColor: { true: theme.tint, false: theme.line }, thumbColor: on ? theme.onTint : theme.soft })}
      />
    </Press>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: TOUCH },
  words: { flex: 1, gap: 1 },
})
