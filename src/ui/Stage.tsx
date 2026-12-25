import { useEffect, useRef, useState, type ReactNode } from 'react'
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type ViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Covered } from '../map/camera'
import { Credits } from '../map/MapParts'
import { Glass } from './Glass'
import { useKeyboard } from './keyboard'
import { ROUND, SIDE, useTheme } from './theme'

/** So much of the map stays free between the controls and the panel, however tall those are. */
const LEAST_MAP = 240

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
  const [above, setAbove] = useState(60)
  const [below, setBelow] = useState(0)
  const measure = (set: (height: number) => void) => ({ nativeEvent: { layout } }: LayoutChangeEvent) => set(Math.round(layout.height))
  const stage = useRef<ViewInstance>(null)
  const keyboard = useKeyboard(stage)
  const edge = whole ? Math.max(insets.bottom, keyboard) : 0
  const covered = { top: insets.top + 8 + above, bottom: (panel ? below + SIDE : 0) + edge }
  const height = Math.max(window.height * 0.74, covered.top + covered.bottom + LEAST_MAP)
  const panelTop = Math.round(height - covered.bottom)
  useEffect(() => onPanel?.(panelTop), [onPanel, panelTop])
  return (
    <View ref={stage} style={whole ? styles.whole : { height }}>
      {map(covered)}
      {/* The time and the battery stay readable on any map. */}
      <View pointerEvents="none" style={[styles.shade, { height: insets.top + 26, backgroundImage: `linear-gradient(${theme.dark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(255, 255, 255, 0.8)'}, transparent)` }]} />
      <View pointerEvents="box-none" style={[styles.top, { top: insets.top + 8 }]} onLayout={measure(setAbove)}>{top}</View>
      <View pointerEvents="box-none" style={[styles.bottom, { bottom: (panel ? SIDE : 10) + edge }]}>
        <View pointerEvents="box-none" style={styles.above}><View>{aside}</View><Credits /></View>
        {panel && <View onLayout={measure(setBelow)}><Glass style={styles.panel}>{panel}</Glass></View>}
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
  panel: { borderRadius: ROUND, borderCurve: 'continuous', padding: 16, gap: 10 },
})
