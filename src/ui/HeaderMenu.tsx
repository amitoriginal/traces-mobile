import { Stack, useNavigation } from 'expo-router'
import { useEffect } from 'react'
import { Platform, StyleSheet } from 'react-native'
import { Icon } from './Icon'
import { Menu, type MenuGroup } from './Menu'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

/** How high the button is that Android draws in a title, and what a finger gets around it. */
const HEIGHT = 40

interface Props { label: string; shown: string; value: string; groups: MenuGroup[]; onChange: (key: string) => void }

/**
 * One value at the right of the title, which opens the phone's own menu. On an iPhone the title bar makes the button itself, with its
 * glass. Android's title bar has no words on its menus.
 */
export const HeaderMenu = (props: Props) => (Platform.OS === 'ios' ? <InBar {...props} /> : <OnTitle {...props} />)

const InBar = ({ label, shown, value, groups, onChange }: Props) => (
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

function OnTitle({ label, shown, value, groups, onChange }: Props) {
  const theme = useTheme()
  const navigation = useNavigation()
  // The title keeps what it was given last, also when nothing gives it any more, as below the list of trips.
  useEffect(() => () => navigation.setOptions({ headerRight: undefined }), [navigation])
  return (
    <Stack.Screen
      options={{
        headerRight: () => (
          <Menu {...{ label, shown, value, groups, onChange }} hitSlop={(TOUCH - HEIGHT) / 2} inside={[styles.chip, { backgroundColor: theme.wash }]}>
            <Text look="small" bold maxFontSizeMultiplier={1.4} style={{ color: theme.onWash }}>{shown}</Text>
            <Icon name="down" size={16} color={theme.onWash} />
          </Menu>
        ),
      }}
    />
  )
}

const styles = StyleSheet.create({
  chip: { minHeight: HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 100, paddingLeft: 16, paddingRight: 10 },
})
