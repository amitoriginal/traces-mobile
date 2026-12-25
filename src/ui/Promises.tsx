import { Platform, StyleSheet, View } from 'react-native'
import { Icon, type IconName } from './Icon'
import { Text } from './Text'
import { useTheme } from './theme'

const PHONE = Platform.OS === 'ios' ? 'iPhone' : 'phone'

/**
 * What Traces promises about privacy. The welcome and the page About Traces both show it, so it is written once. Every sentence
 * must stay true: a new outside address or anything that sends data changes it. The street map, the one outside address, is
 * explained next to its switch in the settings, as the owner chose for the web app.
 */
const PROMISES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'phone', title: 'Never uploaded.', text: `Your days are saved and worked out on your ${PHONE} and nowhere else. Traces has no accounts and no server to send them to.` },
  { icon: 'folder', title: 'Your own files.', text: Platform.OS === 'ios' ? 'What Traces saves by itself are plain files. You find them in the Files app, under On My iPhone.' : 'What Traces saves by itself are plain files. You can put a copy of them wherever you like.' },
  { icon: 'lock', title: 'No tracking.', text: 'No analytics, no ads and no trackers.' },
]

export function Promises() {
  const theme = useTheme()
  return PROMISES.map(({ icon, title, text }) => (
    <View key={title} style={styles.promise} accessible accessibilityLabel={`${title} ${text}`}>
      <View style={styles.icon}><Icon name={icon} size={24} color={theme.data.places} /></View>
      <Text style={styles.grow}><Text bold>{title}</Text> <Text tone="soft">{text}</Text></Text>
    </View>
  ))
}

const styles = StyleSheet.create({
  promise: { flexDirection: 'row', gap: 16 },
  icon: { width: 28, alignItems: 'center', paddingTop: 1 },
  grow: { flex: 1 },
})
