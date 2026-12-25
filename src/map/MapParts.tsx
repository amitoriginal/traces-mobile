import { useEffect, useRef, useState } from 'react'
import { AppState, Linking, StyleSheet, View } from 'react-native'
import { setSetting, useSetting } from '@web/data/settings'
import { Glass } from '../ui/Glass'
import { Icon } from '../ui/Icon'
import { Button, SmallButton } from '../ui/parts'
import { Press } from '../ui/Press'
import { Text } from '../ui/Text'
import { TOUCH, useTheme } from '../ui/theme'
import { askForStreets, useStreets } from './streets'

/** What the map service learns. It stands next to the switch for streets, and where a map offers to turn them on. */
export const STREETS_NOTE = 'Streets come from OpenFreeMap, a free map service. It receives the areas you look at and your IP address. Your steps, photos, calendar and exact places are never sent.'
/** The owner chose one second for the web app on 21 December 2026, knowing that the rules of OpenStreetMap name five. */
const CREDITS_TIME = 1000

/** A round button on a map. */
export function MapButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Glass style={styles.round} interactive>
      <Press onPress={onPress} accessibilityLabel={label} round={TOUCH} style={styles.inside}>{children}</Press>
    </Glass>
  )
}

/** A button with a word on a map. */
export const MapPill = ({ title, onPress, label = title }: { title: string; onPress: () => void; label?: string }) => (
  <Glass style={styles.pill} interactive><Press onPress={onPress} accessibilityLabel={label} round={TOUCH} style={styles.pillInside}><Text look="small" bold>{title}</Text></Press></Glass>
)

/** Switches between looking down and looking across. Only while streets are drawn, because outlines have nothing that could stand up. */
export function TiltButton() {
  const flat = useSetting('flat')
  const { drawn } = useStreets()
  if (!drawn || flat === undefined) return null
  return <MapButton label={flat ? 'Switch to 3D' : 'Switch to 2D'} onPress={() => { void setSetting('flat', !flat) }}><Text look="small" bold maxFontSizeMultiplier={1.4}>{flat ? '3D' : '2D'}</Text></MapButton>
}

/** Offers streets where they are switched off, and says first what that means. */
export function StreetsQuestion() {
  const streets = useSetting('streets')
  const [asking, setAsking] = useState(false)
  if (streets !== false) return null
  if (!asking) return <View style={styles.right}><MapPill title="Show streets" onPress={() => setAsking(true)} /></View>
  return (
    <Glass style={styles.question}>
      <Text look="small">{STREETS_NOTE}</Text>
      <View style={styles.answers}>
        <Button main title="Turn on" onPress={() => {
          setAsking(false)
          void setSetting('streets', true)
        }} />
        <Button title="Not now" onPress={() => setAsking(false)} />
      </View>
    </Glass>
  )
}

/** Shows while the map service can't be reached. The person's own places are there all the same. */
export function NoStreets() {
  // Whoever comes back to the app may have a connection again.
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void askForStreets() })
    return () => listener.remove()
  }, [])
  return (
    <Glass style={styles.notice}>
      <Text look="note" style={styles.grow}>No connection to the street map. Your own places still show.</Text>
      <SmallButton title="Try again" onPress={() => { void askForStreets() }} />
    </Glass>
  )
}

/** Who made the street map. It shows by itself first, and then waits behind a small button. The outlines need no credits. */
export function Credits() {
  const theme = useTheme()
  const { drawn } = useStreets()
  const [isOpen, setOpen] = useState(true)
  // Only the first time it closes by itself. Whoever opens it wants to read it, and has to come to the links.
  const isFirst = useRef(true)
  useEffect(() => {
    if (!drawn || !isFirst.current) return
    const timer = setTimeout(() => {
      isFirst.current = false
      setOpen(false)
    }, CREDITS_TIME)
    return () => clearTimeout(timer)
  }, [drawn])
  if (!drawn) return null
  const link = (title: string, address: string) => <Text look="tiny" accessibilityRole="link" onPress={() => { void Linking.openURL(address) }}>{title}</Text>
  return (
    <View style={[styles.credits, { backgroundColor: theme.data.onMap }]}>
      {isOpen && <>{link('© OpenMapTiles', 'https://www.openmaptiles.org/')}{link('© OpenStreetMap', 'https://www.openstreetmap.org/copyright')}</>}
      <Press onPress={() => {
        isFirst.current = false
        setOpen(open => !open)
      }} accessibilityLabel="Who made this map" accessibilityState={{ expanded: isOpen }} hitSlop={(TOUCH - 18) / 2} round={12}><Icon name="info" size={18} color={theme.ink} /></Press>
    </View>
  )
}

const styles = StyleSheet.create({
  round: { width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2 },
  inside: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  right: { alignSelf: 'flex-end' },
  pill: { borderRadius: TOUCH / 2, alignSelf: 'flex-start' },
  pillInside: { minHeight: TOUCH, paddingHorizontal: 18, justifyContent: 'center' },
  question: { borderRadius: 24, padding: 16, gap: 12 },
  answers: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  notice: { borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  credits: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 4, paddingVertical: 3 },
})
