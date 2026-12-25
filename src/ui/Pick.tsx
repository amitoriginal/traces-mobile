import { StyleSheet } from 'react-native'
import { Icon } from './Icon'
import { Menu } from './Menu'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

/** One value that opens the phone's own menu. For a setting, where a row of tabs would look like more screens. */
export function Pick<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (value: T) => void }) {
  const theme = useTheme()
  const shown = options.find(([key]) => key === value)?.[1] ?? ''
  return (
    <Menu label={label} shown={shown} value={value} groups={[{ options: options.map(([key, name]) => ({ key, name })) }]} onChange={key => onChange(key as T)} inside={styles.pick}>
      <Text look="small" bold tone="tint">{shown}</Text>
      <Icon name="down" size={12} color={theme.tint} />
    </Menu>
  )
}

const styles = StyleSheet.create({
  pick: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 12 },
})
