import { SymbolView, type SymbolViewProps } from 'expo-symbols'
import { Platform, useWindowDimensions, type ColorValue } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { ANDROID_ICONS } from './androidIcons'

/** Pictures from each system's own set, by what they mean here. After a new one, run scripts/icons.mjs. */
const ICONS = {
  back: { ios: 'chevron.left', android: 'arrow_back' },
  forward: { ios: 'chevron.right', android: 'chevron_right' },
  earlier: { ios: 'chevron.left', android: 'chevron_left' },
  down: { ios: 'chevron.down', android: 'keyboard_arrow_down' },
  play: { ios: 'play.fill', android: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause' },
  star: { ios: 'star.fill', android: 'star' },
  shield: { ios: 'checkmark.shield.fill', android: 'verified_user' },
  phone: { ios: 'iphone', android: 'mobile' },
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
  list: { ios: 'list.bullet', android: 'format_list_bulleted' },
} satisfies Record<string, { ios: Extract<SymbolViewProps['name'], string>; android: keyof typeof ANDROID_ICONS }>
export type IconName = keyof typeof ICONS

/** An icon grows with the text next to it, but not without end, or it would no longer fit into its button. */
const MOST = 1.4

/** Never says anything to a screen reader. What it means stands in words next to it, or in the label of its button. */
export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color: ColorValue }) {
  const { fontScale } = useWindowDimensions()
  const side = Math.round(size * Math.min(MOST, Math.max(1, fontScale)))
  if (Platform.OS === 'ios') return <SymbolView name={ICONS[name].ios} size={side} tintColor={color} style={{ width: side, height: side }} accessibilityElementsHidden />
  return <Svg width={side} height={side} viewBox="0 0 960 960" importantForAccessibility="no-hide-descendants"><Path d={ANDROID_ICONS[ICONS[name].android]} fill={color} /></Svg>
}
