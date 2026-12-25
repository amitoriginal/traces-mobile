import { Platform, StyleSheet, View } from 'react-native'
import { TOUCH } from '../ui/theme'
import type { Seen } from './BaseMap'
import { projector, type Position } from './camera'

interface Spot extends Position {
  id: string
  label: string
  /** How large it is on the map, in points. */
  size?: number
  selected?: boolean
  onPress?: () => void
}

/**
 * What stands on the map, once more and unseen, for whoever uses a screen reader, a switch or their voice. On Android, the library
 * tells the phone no size for it, so nothing would be found there. A finger goes through to the map.
 */
export function Reachable({ seen, spots }: { seen?: Seen; spots: Spot[] }) {
  if (Platform.OS !== 'android' || !seen) return null
  const project = projector(seen.view, seen.size)
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {spots.map(({ id, label, size = 0, selected, onPress, lat, lon }) => {
        const { x, y } = project({ lat, lon })
        const side = Math.max(size, TOUCH)
        if (x < 0 || y < 0 || x > seen.size.width || y > seen.size.height) return null
        return (
          <View
            key={id}
            accessible
            accessibilityRole={onPress ? 'button' : 'text'}
            accessibilityLabel={label}
            accessibilityState={{ selected }}
            accessibilityActions={onPress && [{ name: 'activate' }]}
            onAccessibilityAction={onPress}
            style={[styles.spot, { left: x - side / 2, top: y - side / 2, width: side, height: side }]}
          />
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({ spot: { position: 'absolute' } })
