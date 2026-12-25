import type { ReactNode } from 'react'
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import { useTheme } from './theme'

/** Something to press. It answers the finger as each system does: Android with a ripple, the iPhone by growing paler. */
export function Press({ children, style, round, disabled, ...rest }: Omit<PressableProps, 'children' | 'style'> & { children: ReactNode; style?: StyleProp<ViewStyle>; round?: number }) {
  const theme = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      disabled={disabled}
      accessibilityState={{ ...rest.accessibilityState, disabled: Boolean(disabled) }}
      android_ripple={{ color: theme.wash, foreground: true }}
      style={({ pressed }) => [round !== undefined && { borderRadius: round, overflow: 'hidden' }, style, Platform.OS === 'ios' && pressed && { opacity: 0.55 }]}
    >
      {children}
    </Pressable>
  )
}
