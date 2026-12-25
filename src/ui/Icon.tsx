import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import type { ColorValue } from 'react-native'

/** Pictures from each system's own set, by what they mean here. */
const ICONS = {
  back: { ios: 'chevron.left', android: 'arrow_back' },
  forward: { ios: 'chevron.right', android: 'chevron_right' },
  earlier: { ios: 'chevron.left', android: 'chevron_left' },
  down: { ios: 'chevron.down', android: 'expand_more' },
  play: { ios: 'play.fill', android: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause' },
  star: { ios: 'star.fill', android: 'star' },
  shield: { ios: 'checkmark.shield.fill', android: 'verified_user' },
  phone: { ios: 'iphone', android: 'smartphone' },
  folder: { ios: 'folder.fill', android: 'folder' },
  lock: { ios: 'lock.fill', android: 'lock' },
  info: { ios: 'info.circle.fill', android: 'info' },
  check: { ios: 'checkmark.circle.fill', android: 'check_circle' },
  warning: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  places: { ios: 'location.fill', android: 'location_on' },
  steps: { ios: 'figure.walk', android: 'directions_walk' },
  photos: { ios: 'photo.fill', android: 'photo' },
  screen: { ios: 'hourglass', android: 'hourglass_top' },
  more: { ios: 'arrow.up', android: 'arrow_upward' },
  fewer: { ios: 'arrow.down', android: 'arrow_downward' },
  same: { ios: 'equal', android: 'equal' },
} satisfies Record<string, SymbolViewProps['name']>
export type IconName = keyof typeof ICONS

/** Never says anything to a screen reader. What it means stands in words next to it, or in the label of its button. */
export const Icon = ({ name, size = 20, color }: { name: IconName; size?: number; color: ColorValue }) => (
  <SymbolView name={ICONS[name]} size={size} tintColor={color} style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
)
