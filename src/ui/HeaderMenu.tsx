import { MenuView, type MenuAction } from '@expo/ui/community/menu'
import { Stack } from 'expo-router'
import { Platform, StyleSheet, View } from 'react-native'
import { Icon } from './Icon'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

export interface MenuGroup { title?: string; options: { key: string; name: string }[] }

/**
 * One value at the right of the title, which opens the phone's own menu. Groups with a title open on their own, so hundreds of
 * months fit. On an iPhone the title bar makes the button itself, with its glass. Android's title bar has no words on its menus.
 */
export function HeaderMenu({ label, shown, value, groups, onChange }: { label: string; shown: string; value: string; groups: MenuGroup[]; onChange: (key: string) => void }) {
  const theme = useTheme()
  if (Platform.OS === 'ios') {
    return (
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu title={label} accessibilityLabel={`${label}, ${shown}`}>
          <Stack.Toolbar.Label>{shown}</Stack.Toolbar.Label>
          {groups.map(({ title, options }) => {
            const actions = options.map(({ key, name }) => <Stack.Toolbar.MenuAction key={key} isOn={key === value} onPress={() => onChange(key)}>{name}</Stack.Toolbar.MenuAction>)
            return title ? <Stack.Toolbar.Menu key={title} title={title}>{actions}</Stack.Toolbar.Menu> : actions
          })}
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
    )
  }
  const action = ({ key, name }: { key: string; name: string }): MenuAction => ({ id: `pick ${key}`, title: name, state: key === value ? 'on' : 'off' })
  return (
    <Stack.Screen
      options={{
        headerRight: () => (
          <MenuView
            key={theme.mode}
            actions={groups.flatMap(({ title, options }): MenuAction[] => (title ? [{ id: title, title, subactions: options.map(action) }] : options.map(action)))}
            onPressAction={({ nativeEvent }) => { if (nativeEvent.event.startsWith('pick ')) onChange(nativeEvent.event.slice(5)) }}
          >
            <View style={[styles.chip, { backgroundColor: theme.wash }]} accessible accessibilityRole="button" accessibilityLabel={`${label}, ${shown}`}>
              <Text look="small" bold maxFontSizeMultiplier={1.4} style={{ color: theme.onWash }}>{shown}</Text>
              <Icon name="down" size={16} color={theme.onWash} />
            </View>
          </MenuView>
        ),
      }}
    />
  )
}

const styles = StyleSheet.create({
  chip: { minHeight: TOUCH - 8, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 100, paddingLeft: 16, paddingRight: 10 },
})
