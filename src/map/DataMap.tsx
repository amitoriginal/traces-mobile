import { Marker } from '@maplibre/maplibre-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native'
import { placeNames, type Box } from '@web/map/names'
import type { Bubble, MapWindow } from '@web/stats/mapData'
import { Text } from '../ui/Text'
import { BaseMap, type MapHandle, type Seen } from './BaseMap'
import { projector, shownBy, type Covered, type Position } from './camera'
import { Reachable } from './Reachable'
import { circleAt } from './touch'
import { useTaps } from './useTaps'

/** From this zoom on, a city no longer fits on the screen, so single places are more useful than whole areas. */
const CLOSE_ZOOM = 8.5
/** How far the map zooms in on a single area. */
export const AREA_CLOSEST = 11
const [SMALLEST, LARGEST] = [18, 64]
/** Between a name and the edge of the screen. */
const MARGIN = 6
/** Where the street map writes the names of cities itself, only the person's own names are added. */
const MOST_NAMES = 8

const at = (p: Position): [number, number] => [p.lon, p.lat]
const windowOf = ({ view, size }: Seen): MapWindow => ({ close: view.zoom >= CLOSE_ZOOM, ...shownBy(view, size) })

/** Circles whose area shows the value, so twice the value looks twice as large. */
export function DataMap({ ref, bubbles, areas, color, chosen, closest = AREA_CLOSEST, covered, still = false, onChoose, onMove }: {
  ref: React.RefObject<MapHandle | null>
  bubbles: Bubble[]
  /** All areas of the chosen period. The map moves to show them when they change. */
  areas: (Position & { id: string })[]
  color: string
  chosen?: string
  closest?: number
  covered: Covered
  still?: boolean
  /** A tap on a circle, or nothing after a second one on the same circle or one beside them. */
  onChoose: (bubble: Bubble | undefined) => void
  /** The map stands still at another place. */
  onMove?: (window: MapWindow) => void
}) {
  const { fontScale } = useWindowDimensions()
  const taps = useTaps()
  const [seen, setSeen] = useState<Seen>()
  /** The last view in which the map stood still. What only matters then isn't worked out for every picture on the way. */
  const [settled, setSettled] = useState<Seen>()
  const [widths, setWidths] = useState<Record<string, number>>({})
  const nameHeight = 19 * fontScale

  const extent = areas.map(a => a.id).sort().join()
  const fitted = useRef<string>(undefined)
  const isReady = seen !== undefined
  useEffect(() => {
    if (!isReady || !areas.length || fitted.current === extent) return
    ref.current?.fit(areas, { duration: fitted.current === undefined ? 0 : 400, closest })
    fitted.current = extent
  }, [ref, isReady, areas, extent, closest])

  // The panel grows with the details of a place, and must not cover the circle they belong to.
  const place = bubbles.find(b => b.id === chosen)
  const revealed = useRef<string>(undefined)
  useEffect(() => {
    if (!chosen) revealed.current = undefined
    if (!isReady || !place || revealed.current === `${chosen} ${covered.bottom}`) return
    revealed.current = `${chosen} ${covered.bottom}`
    ref.current?.reveal(place)
  }, [ref, isReady, place, chosen, covered.bottom])

  const most = Math.max(...bubbles.map(b => b.value), 1)
  const sizeOf = (b: Bubble) => Math.max(SMALLEST, LARGEST * Math.sqrt(b.value / most))
  const choose = (bubble?: Bubble) => onChoose(bubble && bubble.id === chosen ? undefined : bubble)
  const press = (point: [number, number]) => {
    if (!seen) return
    const project = projector(seen.view, seen.size)
    const bubble = bubbles[circleAt(bubbles.map(b => ({ ...project(b), radius: sizeOf(b) / 2 })), point) ?? -1]
    choose(bubble)
  }
  return (
    <BaseMap
      ref={ref}
      places={areas}
      closest={closest}
      covered={covered}
      still={still}
      onTouch={taps.begin}
      onMoves={taps.moved}
      onPress={point => { if (taps.isFirst()) press(point) }}
      onSeen={(now, _, isOver) => {
        setSeen(now)
        if (!isOver && settled) return
        setSettled(now)
        onMove?.(windowOf(now))
      }}
      over={<Reachable seen={settled} spots={bubbles.map(b => ({ id: b.id, lat: b.lat, lon: b.lon, label: `${b.name}: ${b.shown}`, size: sizeOf(b), selected: b.id === chosen, onPress: () => choose(b) }))} />}
    >
      {({ complete }) => (
        <Circles
          {...{ bubbles, color, chosen, covered, seen, widths, nameHeight, sizeOf, press }}
          // The map can tell about the tap before only now, and use up the answer of this one. A circle still opens then, and only doesn't close.
          onChoose={bubble => { if (taps.isFirst() || bubble.id !== chosen) choose(bubble) }}
          named={bubbles.filter((b, i) => b.ownName || b.id === chosen || (i < MOST_NAMES && b.kind === 'area' && !complete))}
          onWidth={(id, width) => setWidths(now => (now[id] === width ? now : { ...now, [id]: width }))}
        />
      )}
    </BaseMap>
  )
}

function Circles({ bubbles, named, color, chosen, covered, seen, widths, nameHeight, sizeOf, press, onChoose, onWidth }: {
  bubbles: Bubble[]
  named: Bubble[]
  color: string
  chosen?: string
  covered: Covered
  seen?: Seen
  widths: Record<string, number>
  nameHeight: number
  sizeOf: (bubble: Bubble) => number
  press: (point: [number, number]) => void
  onChoose: (bubble: Bubble) => void
  onWidth: (id: string, width: number) => void
}) {
  const places = useMemo(() => {
    if (!seen) return new Map<string, { x: number; y: number }>()
    const project = projector(seen.view, seen.size)
    const circles = new Map(bubbles.map(b => [b.id, { ...project(b), radius: sizeOf(b) / 2 }]))
    const room: Box = { left: MARGIN, right: seen.size.width - MARGIN, top: covered.top, bottom: seen.size.height - covered.bottom }
    // The chosen place keeps its name in any case, and then the largest ones.
    const order = [...named].sort((a, b) => Number(b.id === chosen) - Number(a.id === chosen))
    const found = placeNames(order.map(b => ({ circle: circles.get(b.id)!, width: widths[b.id] ?? 80, height: nameHeight, wanted: b.ownName || b.id === chosen })), [...circles.values()], room)
    return new Map(order.flatMap((b, i) => (found[i] ? [[b.id, found[i]] as const] : [])))
  }, [seen, bubbles, named, chosen, covered, widths, nameHeight, sizeOf])

  return (
    <>
      {/* The largest first, so small circles lie on top and can always be tapped. */}
      {bubbles.map((b, i) => {
        const size = sizeOf(b)
        const isChosen = b.id === chosen
        return (
          <Marker
            key={b.id}
            id={`circle ${b.id}`}
            lngLat={at(b)}
            // From its corner and not from its middle, because Android would leave it where it was when it grows.
            anchor="top-left"
            offset={[-size / 2, -size / 2]}
            style={{ zIndex: i }}
            // The iPhone knows which one was tapped. Android takes the first one that it finds there, which can lie below another.
            onPress={({ nativeEvent: { point } }) => (Platform.OS === 'ios' ? onChoose(b) : press([point[0], point[1]]))}
          >
            <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: `${color}d9` }, isChosen && styles.chosen]} />
          </Marker>
        )
      })}
      {named.map((b, i) => {
        const place = places.get(b.id)
        const width = widths[b.id]
        return (
          <Marker key={`name ${b.id}`} id={`name ${b.id}`} lngLat={at(b)} anchor="top-left" offset={place ? [Math.round(place.x), Math.round(place.y)] : [0, 0]} style={{ zIndex: bubbles.length + i }}>
            <View pointerEvents="none" style={{ opacity: place && width ? 1 : 0 }} onLayout={({ nativeEvent: { layout } }) => onWidth(b.id, Math.round(layout.width))}>
              <Text look="note" bold numberOfLines={1} style={styles.name}>{b.name}</Text>
            </View>
          </Marker>
        )
      })}
    </>
  )
}

const styles = StyleSheet.create({
  circle: { borderWidth: 2, borderColor: '#ffffff' },
  chosen: { borderWidth: 4, borderColor: '#191919' },
  // The street map is light also in the dark, and so is what stands directly on it.
  name: { color: '#191919', backgroundColor: 'rgba(255, 255, 255, 0.88)', borderRadius: 7, overflow: 'hidden', paddingHorizontal: 5, maxWidth: 200 },
})
