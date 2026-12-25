import { Host, Switch as MaterialSwitch } from '@expo/ui'
import { Platform, StyleSheet, Switch, View } from 'react-native'
import { Press } from './Press'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

/**
 * The phone's own switch, with what it switches at its left. The words can be tapped as well, and a screen reader finds one switch
 * and not three things. The switch itself keeps its own touch, because on an iPhone it can also be pushed over. React Native's switch
 * is the one of older Android versions, so there it comes from Expo.
 */
export function Toggle({ label, detail, on, disabled = false, onChange }: { label: string; detail?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const theme = useTheme()
  return (
    <Press onPress={() => onChange(!on)} disabled={disabled} accessibilityRole="switch" accessibilityLabel={[label, detail].filter(Boolean).join('. ')} accessibilityState={{ checked: on }} style={styles.row}>
      <View style={styles.words}>
        <Text>{label}</Text>
        {detail ? <Text look="small" tone="soft">{detail}</Text> : null}
      </View>
      {Platform.OS === 'ios'
        ? <Switch value={on} disabled={disabled} onValueChange={onChange} accessible={false} trackColor={{ true: theme.data.places }} />
        : <View importantForAccessibility="no-hide-descendants"><Host key={theme.mode} style={styles.material}><MaterialSwitch value={on} disabled={disabled} onValueChange={onChange} /></Host></View>}
    </Press>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: TOUCH },
  words: { flex: 1, gap: 1 },
  material: { width: 52, height: TOUCH },
})
