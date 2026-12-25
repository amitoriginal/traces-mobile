import { StyleSheet } from 'react-native'
import { Glass } from './Glass'
import { Icon } from './Icon'
import { Menu } from './Menu'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

/** One value on a map, which opens the phone's own menu. */
export function GlassMenu({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  const theme = useTheme()
  const shown = options.find(([key]) => key === value)?.[1] ?? ''
  return (
    <Glass style={styles.pill} interactive>
      <Menu label={label} shown={shown} value={value} groups={[{ options: options.map(([key, name]) => ({ key, name })) }]} onChange={onChange} inside={styles.inside}>
        <Text look="small" bold maxFontSizeMultiplier={1.6}>{shown}</Text>
        <Icon name="down" size={12} color={theme.soft} />
      </Menu>
    </Glass>
  )
}

const styles = StyleSheet.create({
  pill: { borderRadius: TOUCH / 2 },
  inside: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 18 },
})
