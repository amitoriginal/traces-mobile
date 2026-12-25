import { MenuView } from '@expo/ui/community/menu'
import { StyleSheet, View } from 'react-native'
import { Icon } from './Icon'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

/** One value that opens the phone's own menu. For a setting, where a row of tabs would look like more screens. */
export function Pick<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (value: T) => void }) {
  const theme = useTheme()
  const shown = options.find(([key]) => key === value)?.[1] ?? ''
  return (
    <MenuView key={theme.mode} actions={options.map(([key, title]) => ({ id: `pick ${key}`, title, state: key === value ? 'on' as const : 'off' as const }))} onPressAction={({ nativeEvent }) => {
      const found = options.find(([key]) => `pick ${key}` === nativeEvent.event)
      if (found) onChange(found[0])
    }}>
      <View style={styles.pick} accessible accessibilityRole="button" accessibilityLabel={`${label}, ${shown}`}>
        <Text look="small" bold tone="tint">{shown}</Text>
        <Icon name="down" size={12} color={theme.tint} />
      </View>
    </MenuView>
  )
}

const styles = StyleSheet.create({
  pick: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 12 },
})
