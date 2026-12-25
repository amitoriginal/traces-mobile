import { MenuView, type MenuAction, type MenuComponentRef } from '@expo/ui/community/menu'
import { useRef, type ReactNode } from 'react'
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native'
import { Press } from './Press'
import { useTheme } from './theme'

/** Choices below each other. A group with a title opens on its own, so hundreds of months fit. */
export interface MenuGroup { title?: string; options: { key: string; name: string }[] }

/**
 * The phone's own menu behind something that shows the chosen value. On Android, Expo's menu only opens for a finger, so there the button
 * opens it. Then a keyboard, a switch and a screen reader can, too.
 */
export function Menu({ label, shown, value, groups, onChange, style, inside, hitSlop, children }: {
  label: string
  /** What the button says. A voice finds it by these words. */
  shown: string
  value: string
  groups: MenuGroup[]
  onChange: (key: string) => void
  style?: StyleProp<ViewStyle>
  inside: StyleProp<ViewStyle>
  hitSlop?: number
  children: ReactNode
}) {
  const theme = useTheme()
  const menu = useRef<MenuComponentRef>(null)
  const action = ({ key, name }: { key: string; name: string }): MenuAction => ({ id: `pick ${key}`, title: name, state: key === value ? 'on' : 'off' })
  return (
    <MenuView
      ref={menu}
      key={theme.mode}
      style={style}
      actions={groups.flatMap(({ title, options }): MenuAction[] => (title ? [{ id: title, title, subactions: options.map(action) }] : options.map(action)))}
      onPressAction={({ nativeEvent }) => { if (nativeEvent.event.startsWith('pick ')) onChange(nativeEvent.event.slice(5)) }}
    >
      {Platform.OS === 'android'
        ? <Press onPress={() => menu.current?.show()} accessibilityLabel={`${label}, ${shown}`} hitSlop={hitSlop} round={100} style={inside}>{children}</Press>
        : <View style={inside} accessible accessibilityRole="button" accessibilityLabel={`${label}, ${shown}`}>{children}</View>}
    </MenuView>
  )
}
