import { MenuView } from '@expo/ui/community/menu'
import { StyleSheet, View } from 'react-native'
import { Glass } from './Glass'
import { Icon } from './Icon'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

/** One value on a map, which opens the phone's own menu. */
export function GlassMenu({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  const theme = useTheme()
  const shown = options.find(([key]) => key === value)?.[1] ?? ''
  return (
    <Glass style={styles.pill} interactive>
      <MenuView key={theme.mode} actions={options.map(([key, title]) => ({ id: `pick ${key}`, title, state: key === value ? 'on' as const : 'off' as const }))} onPressAction={({ nativeEvent }) => { if (nativeEvent.event.startsWith('pick ')) onChange(nativeEvent.event.slice(5)) }}>
        <View style={styles.inside} accessible accessibilityRole="button" accessibilityLabel={`${label}, ${shown}`}>
          <Text look="small" bold maxFontSizeMultiplier={1.6}>{shown}</Text>
          <Icon name="down" size={12} color={theme.soft} />
        </View>
      </MenuView>
    </Glass>
  )
}

const styles = StyleSheet.create({
  pill: { borderRadius: TOUCH / 2 },
  inside: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18 },
})
