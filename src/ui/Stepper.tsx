import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Glass } from './Glass'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

/**
 * What a page with a map is about, with a way to the one before and after. With `onPress`, there is more to choose from, and then it is a
 * button and says so. Otherwise it is the heading of the page.
 */
export function Stepper({ title, label = title, hint, onPress, before, after }: { title: string; label?: string; hint?: string; onPress?: () => void; before: ReactNode; after: ReactNode }) {
  const theme = useTheme()
  const words = <Text bold numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.5} style={styles.shrink}>{title}</Text>
  return (
    <Glass style={styles.stepper}>
      {before}
      {onPress
        ? <Press onPress={onPress} accessibilityLabel={label} accessibilityHint={hint} style={styles.title}>{words}<Icon name="down" size={12} color={theme.soft} /></Press>
        : <View accessible accessibilityRole="header" accessibilityLabel={label} style={styles.title}>{words}</View>}
      {after}
    </Glass>
  )
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  stepper: { flex: 1, flexDirection: 'row', alignItems: 'center', height: TOUCH + 4, borderRadius: TOUCH, paddingHorizontal: 2 },
  title: { flex: 1, height: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
})
