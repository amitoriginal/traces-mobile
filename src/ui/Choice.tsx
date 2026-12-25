import SegmentedControl from '@expo/ui/community/segmented-control'
import { useWindowDimensions } from 'react-native'

/** A row of choices where one is always selected, drawn by the phone. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: Record<T, string>; value: T; onChange: (value: T) => void }) {
  const { fontScale } = useWindowDimensions()
  const keys = Object.keys(options) as T[]
  return (
    <SegmentedControl
      values={keys.map(key => options[key])}
      selectedIndex={keys.indexOf(value)}
      onChange={({ nativeEvent }) => { const next = keys[nativeEvent.selectedSegmentIndex]; if (next !== undefined && next !== value) onChange(next) }}
      accessibilityLabel={label}
      style={{ height: Math.max(40, 30 * Math.min(fontScale, 1.6)) }}
    />
  )
}
