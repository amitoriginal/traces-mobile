import { useState, type ReactNode, type Ref } from 'react'
import { Animated, StyleSheet, View, type ScrollViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Covered } from '../map/camera'
import { MapButton, StreetsQuestion, TiltButton } from '../map/MapParts'
import { Icon } from './Icon'
import { AboveKeyboard } from './keyboard'
import { cardsBelow } from './Page'
import { Card } from './parts'
import { Stage } from './Stage'
import { useTheme } from './theme'

/** How the cover below the time fades out, strip by strip. A gradient can't use the colors that Android takes from the wallpaper. */
const FADE = [0.85, 0.65, 0.45, 0.28, 0.14, 0.05]

/**
 * A page that begins with a map over the full width, and goes on with cards below it. Without a map, what floats on it simply
 * stands above the cards. `title` is what the page is about, next to the way back.
 */
export function MapPage({ ref, map, title, panel, aside, onBack, children }: { ref?: Ref<ScrollViewInstance>; map?: (covered: Covered) => ReactNode; title: ReactNode; panel: ReactNode; aside?: ReactNode; onBack?: () => void; children: ReactNode }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [scrolled] = useState(() => new Animated.Value(0))
  /** Until there, only the map scrolls below the time, and that stays readable on it. */
  const [panelTop, setPanelTop] = useState(0)
  const covered = Math.max(0, panelTop - insets.top - 24)
  const top = (
    <>
      <View style={styles.controls}>
        {onBack && <MapButton label="Back" onPress={onBack}><Icon name="back" size={20} color={theme.ink} /></MapButton>}
        {title}
        {map && <TiltButton />}
      </View>
      {map ? <StreetsQuestion /> : aside}
    </>
  )
  return (
    <View style={[styles.page, { backgroundColor: theme.page }]}>
      <AboveKeyboard>
        <Animated.ScrollView
          ref={ref}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrolled } } }], { useNativeDriver: true })}
        >
          {map
            ? <Stage map={map} top={top} panel={panel} aside={aside} onPanel={setPanelTop} />
            : <View style={[cardsBelow, { paddingTop: insets.top + 8 }]}>{top}<Card>{panel}</Card></View>}
          <View style={cardsBelow}>{children}</View>
        </Animated.ScrollView>
      </AboveKeyboard>
      {/* Once cards scroll below the time and the battery, those stay readable. */}
      <Animated.View pointerEvents="none" style={[styles.edge, { opacity: scrolled.interpolate({ inputRange: [covered, covered + 24], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
        <View style={{ height: insets.top, backgroundColor: theme.page }} />
        {FADE.map(opacity => <View key={opacity} style={[styles.fade, { backgroundColor: theme.page, opacity }]} />)}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  edge: { position: 'absolute', top: 0, left: 0, right: 0 },
  fade: { height: 3 },
})
