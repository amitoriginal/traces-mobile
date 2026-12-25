import { useRouter } from 'expo-router'
import { Image, Modal, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRemembered } from '../remembered'
import { useTraces } from '../traces'
import { Button } from './parts'
import { Promises } from './Promises'
import { Text } from './Text'
import { useTheme } from './theme'
import icon from '../../assets/splash.png'

/**
 * What a first visit opens with: what Traces is and what it promises about privacy, before the made-up person behind it. It shows
 * once, and never to someone who already has days of their own.
 */
export function Welcome() {
  const { model } = useTraces()
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const router = useRouter()
  const [welcomed, setWelcomed] = useRemembered('welcomed')
  const close = () => setWelcomed(true)
  return (
    <Modal visible={!welcomed && model.data.isSample} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={[styles.page, { backgroundColor: theme.page }]}>
        <ScrollView contentContainerStyle={styles.words}>
          <Image source={icon} style={styles.icon} accessibilityElementsHidden importantForAccessibility="no" />
          <Text look="huge" accessibilityRole="header" style={styles.center}>Welcome to Traces</Text>
          <Text tone="soft" style={styles.center}>Where the days go.</Text>
          <Text style={[styles.center, styles.intro]}>Your days on a map, the places you go and the patterns in your weeks, shown only to you.</Text>
          <View style={styles.promises}><Promises /></View>
          <Text look="small" tone="soft" style={styles.center}>Until there is something of your own, Traces shows the days of a made-up person.</Text>
        </ScrollView>
        <View style={[styles.buttons, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <Button main wide title="Use my own data" onPress={() => { close(); router.navigate('/data') }} />
          <Button wide title="Look around" onPress={close} />
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  words: { flexGrow: 1, alignItems: 'center', gap: 8, paddingHorizontal: 26, paddingTop: 52, paddingBottom: 20 },
  icon: { width: 92, height: 92, marginBottom: 14 },
  center: { textAlign: 'center' },
  intro: { maxWidth: 330, marginTop: 8 },
  promises: { alignSelf: 'stretch', gap: 20, marginTop: 26, marginBottom: 22 },
  buttons: { gap: 10, paddingHorizontal: 26, paddingTop: 10 },
})
