import { Camera, Map, type CameraRef, type ViewStateChangeEvent } from '@maplibre/maplibre-react-native'
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { StyleSheet, View as Box, type NativeSyntheticEvent } from 'react-native'
import { useSetting } from '@web/data/settings'
import { wantsCalm } from '../ui/motion'
import { CLOSEST, EDGE, FARTHEST, lookAt, lookAtAll, projector, tiltAt, type Covered, type Position, type Size, type View } from './camera'
import { useDrawing } from './streets'

export interface MapHandle {
  /** Moves the map to show all places. */
  fit: (places: Position[], options?: { duration?: number; closest?: number }) => void
  flyTo: (place: Position, zoom: number) => void
  /** Moves the map just enough that a place does not hide behind the controls or the panel. */
  reveal: (place: Position) => void
}

/** What the map looks like now, for everything that is laid out on it. */
export interface Seen { view: View; size: Size }

/**
 * The map below everything. `closest` is how far it zooms in by itself, and `covered` what floats on it. With `still`, one finger
 * scrolls the page and doesn't move the map, as in a list. Two fingers still zoom.
 */
export function BaseMap({ ref, places, closest, covered, still = false, onSeen, onTouch, onMoves, onPress, over, children }: {
  ref?: Ref<MapHandle>
  /** Where the map begins. */
  places: Position[]
  closest: number
  covered: Covered
  still?: boolean
  /** The map shows something else now. `byHand` says that a finger moved it, and `isOver` that it stands still again. */
  onSeen?: (seen: Seen, byHand: boolean, isOver: boolean) => void
  /** A finger came down on the map, or on something that stands there. */
  onTouch?: () => void
  /** The map begins to move, by hand or by itself. */
  onMoves?: () => void
  /** The map was tapped, at a point in the map. */
  onPress?: (point: [x: number, y: number]) => void
  /** What lies over the map without being a part of it. */
  over?: ReactNode
  children?: ReactNode | ((drawing: ReturnType<typeof useDrawing>) => ReactNode)
}) {
  const drawing = useDrawing()
  const flat = useSetting('flat')
  const tilted = drawing.streets && flat === false
  const camera = useRef<CameraRef>(null)
  const [size, setSize] = useState<Size>()
  const now = useRef<View>(undefined)
  /** How far the map was tilted when it began to move. */
  const before = useRef<number>(undefined)
  /** A tilt set by hand stays until the map moves by itself. */
  const byHand = useRef(false)

  const move = (view: View | undefined, duration: number) => {
    if (!view) return
    byHand.current = false
    now.current = view
    if (duration && !wantsCalm()) camera.current?.easeTo({ ...view, duration, easing: 'ease' })
    else camera.current?.jumpTo(view)
  }
  useImperativeHandle(ref, () => ({
    fit: (targets, { duration = 0, closest: nearest = closest } = {}) => { if (size) move(lookAtAll(targets, nearest, { size, covered, tilted }), duration) },
    flyTo: (place, zoom) => { if (size) move(lookAt(place, Math.max(now.current?.zoom ?? 0, zoom), { size, covered, tilted }), 900) },
    reveal: place => {
      if (!size || !now.current) return
      const { x, y } = projector(now.current, size)(place)
      const isSeen = x > 0 && x < size.width && y > covered.top + EDGE && y < size.height - covered.bottom - EDGE
      if (!isSeen) move(lookAt(place, now.current.zoom, { size, covered, tilted }), 300)
    },
  }))

  // Switching between 2D and 3D, or streets that come later, only tilt the map. Where it looks stays.
  const settled = useRef(tilted)
  useEffect(() => {
    if (settled.current === tilted) return
    settled.current = tilted
    if (now.current) move({ ...now.current, bearing: 0, pitch: tilted ? tiltAt(now.current.zoom) : 0 }, 400)
  }, [tilted])

  const seen = ({ nativeEvent: { center, zoom, bearing, pitch, userInteraction } }: NativeSyntheticEvent<ViewStateChangeEvent>, isOver: boolean) => {
    if (!size) return
    const view: View = { center: [center[0], center[1]], zoom, bearing, pitch }
    now.current = view
    onSeen?.({ view, size }, userInteraction, isOver)
    if (!isOver || !userInteraction || !tilted) return
    // Compared with the last event, it would never have changed, because each one tells of a small step only.
    if (before.current !== undefined && Math.abs(before.current - pitch) > 1) byHand.current = true
    // Whoever zooms in by hand sees the buildings rise, too.
    if (!byHand.current && Math.abs(pitch - tiltAt(zoom)) > 1) move({ ...view, pitch: tiltAt(zoom) }, 300)
  }

  const [first] = useState(() => places)
  const start = size && lookAtAll(first, closest, { size, covered, tilted })
  return (
    <Box style={StyleSheet.absoluteFill} onTouchStart={onTouch} onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}>
      {size && drawing.style && (
        // Its own words are about the library and its compass. What someone can do here is in `over`.
        <Box accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
          <Map
            style={StyleSheet.absoluteFill}
            // In a page that scrolls, a map of its own kind on Android would trail behind the page.
            androidView={still ? 'texture' : 'surface'}
            mapStyle={drawing.style}
            dragPan={!still}
            touchRotate={tilted}
            touchPitch={tilted && !still}
            attribution={false}
            logo={false}
            compass={false}
            scaleBar={false}
            onPress={({ nativeEvent: { point } }) => onPress?.([point[0], point[1]])}
            onRegionWillChange={() => {
              before.current = now.current?.pitch
              onMoves?.()
            }}
            onRegionIsChanging={event => seen(event, false)}
            onRegionDidChange={event => seen(event, true)}
          >
            <Camera ref={camera} minZoom={FARTHEST} maxZoom={CLOSEST} initialViewState={start ? { center: start.center, zoom: start.zoom, pitch: start.pitch } : { center: [0, 25], zoom: FARTHEST }} />
            {typeof children === 'function' ? children(drawing) : children}
          </Map>
        </Box>
      )}
      {over}
    </Box>
  )
}
