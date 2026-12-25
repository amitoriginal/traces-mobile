import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ScrollView, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type ViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Covered } from '../map/camera'
import { Credits, NoStreets } from '../map/MapParts'
import { useStreets } from '../map/streets'
import { Glass } from './Glass'
import { useKeyboard } from './keyboard'
import { ROUND, SIDE, useTheme } from './theme'

/** So much of the map stays free between the controls and the panel, however tall those are. */
const LEAST_MAP = 240
/** With large text and the keyboard up, a panel on a whole map needs more than there is. It leaves this much and scrolls. */
const LEAST_TOP = 24

/**
 * A map over the full width with controls floating on it: some above, and a panel below. It takes most of the screen, so whatever
 * comes next still shows that there is more. With `whole`, it takes all of it, and the panel stays above the keyboard.
 */
export function Stage({ map, top, panel, aside, whole = false, onPanel }: {
  map: (covered: Covered) => ReactNode
  top: ReactNode
  panel?: ReactNode
  /** A small button at the left, right above the panel. */
  aside?: ReactNode
  whole?: boolean
  /** Where the panel begins, from the top of the map. */
  onPanel?: (top: number) => void
}) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const window = useWindowDimensions()
  const { unavailable } = useStreets()
  const [above, setAbove] = useState(60)
  const [below, setBelow] = useState(0)
  const [tall, setTall] = useState(window.height)
  const measure = (set: (height: number) => void) => ({ nativeEvent: { layout } }: LayoutChangeEvent) => set(Math.round(layout.height))
  const stage = useRef<ViewInstance>(null)
  const keyboard = useKeyboard(stage)
  const edge = whole ? Math.max(insets.bottom, keyboard) : 0
  const hasBelow = Boolean(panel) || unavailable
  const covered = { top: insets.top + 8 + above, bottom: (hasBelow ? below + SIDE : 0) + edge }
  const height = Math.max(window.height * 0.74, covered.top + covered.bottom + LEAST_MAP)
  const panelTop = Math.round(height - covered.bottom)
  useEffect(() => onPanel?.(panelTop), [onPanel, panelTop])
  return (
    <View ref={stage} style={whole ? styles.whole : { height }} onLayout={whole ? measure(setTall) : undefined}>
      {map(covered)}
      {/* The time and the battery stay readable on any map. */}
      <View pointerEvents="none" style={[styles.shade, { height: insets.top + 26, backgroundImage: `linear-gradient(${theme.dark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(255, 255, 255, 0.8)'}, transparent)` }]} />
      <View pointerEvents="box-none" style={[styles.top, { top: insets.top + 8 }]} onLayout={measure(setAbove)}>{top}</View>
      <View pointerEvents="box-none" style={[styles.bottom, { bottom: (hasBelow ? SIDE : 10) + edge }]}>
        <View pointerEvents="box-none" style={styles.above}><View>{aside}</View><Credits /></View>
        {/* The notice counts as covered, too, or it would hide the places that it says still show. */}
        {hasBelow && (
          <View pointerEvents="box-none" style={styles.floating} onLayout={measure(setBelow)}>
            {unavailable && <NoStreets />}
            {panel && (whole
              ? <Glass style={styles.sheet}><ScrollView style={[styles.sheet, { maxHeight: tall - edge - insets.top - SIDE - LEAST_TOP }]} contentContainerStyle={styles.panel} keyboardShouldPersistTaps="handled" alwaysBounceVertical={false}>{panel}</ScrollView></Glass>
              : <Glass style={[styles.sheet, styles.panel]}>{panel}</Glass>)}
          </View>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  whole: { flex: 1 },
  shade: { position: 'absolute', top: 0, left: 0, right: 0 },
  top: { position: 'absolute', left: SIDE, right: SIDE, gap: 10 },
  bottom: { position: 'absolute', left: SIDE, right: SIDE, gap: 8 },
  above: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  floating: { gap: 8 },
  sheet: { borderRadius: ROUND, borderCurve: 'continuous' },
  panel: { padding: 16, gap: 10 },
})
