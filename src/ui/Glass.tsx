import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { useTheme } from './theme'

/** Apple's own glass, from iOS 26 on. The iPhone makes it solid by itself for whoever turned on Reduce Transparency. */
export const HAS_GLASS = isLiquidGlassAvailable()

/**
 * Small glass turns light by itself on something light, and the street map is light in the dark, too. The words on it would stay light and
 * be gone. With this much of a dark color it stays dark.
 */
const DARK = 'rgba(28, 28, 30, 0.7)'

/**
 * Something that floats on a map. On Android and on older iPhones it is a solid surface with a shadow, as those systems do it.
 * It never becomes transparent as a whole, because glass can't be drawn then.
 */
export function Glass({ children, style, interactive = false }: { children: ReactNode; style?: StyleProp<ViewStyle>; interactive?: boolean }) {
  const theme = useTheme()
  if (HAS_GLASS) return <GlassView style={style} isInteractive={interactive} colorScheme={theme.mode} tintColor={theme.dark ? DARK : undefined}>{children}</GlassView>
  return <View style={[styles.solid, { backgroundColor: theme.card }, style]}>{children}</View>
}

const styles = StyleSheet.create({
  solid: { elevation: 3, shadowColor: '#141828', shadowOpacity: 0.16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
})
