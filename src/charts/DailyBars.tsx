import { useMemo, useRef, useState } from 'react'
import { StyleSheet, useWindowDimensions, View, type GestureResponderEvent } from 'react-native'
import Svg, { Line, Path, Rect } from 'react-native-svg'
import { addDays, formatDay } from '@web/data/dates'
import type { DayKey } from '@web/data/types'
import type { Bucket, BucketSize } from '@web/stats/daily'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import type { TableData } from './ChartCard'
import { DayReadout } from './DayReadout'
import { axisFor, pathThrough } from './scale'

const HEIGHT = 200
/** Above the highest line, so half of its words are not cut off. */
const TOP = 10

const monthYear: Intl.DateTimeFormatOptions = { month: 'long', year: 'numeric' }
/** No two-digit years, because "Feb 26" reads like a day. */
const AXIS_DATES: Record<BucketSize, Intl.DateTimeFormatOptions> = { day: { day: 'numeric', month: 'short' }, week: { month: 'short' }, month: { month: 'short', year: 'numeric' } }
const bucketName = (start: string, size: BucketSize) =>
  size === 'day' ? formatDay(start) : size === 'month' ? formatDay(start, monthYear) : `${formatDay(start, { day: 'numeric', month: 'short' })} to ${formatDay(addDays(start, 6), { day: 'numeric', month: 'short' })}`

/** Bars for each day, week or month, with the average of seven days as a line. A finger can slide along them. */
export function DailyBars({ buckets, size, kind, format, axisFormat, axisStep, unit, label, onOpen }: {
  buckets: Bucket[]
  size: BucketSize
  kind: 'steps' | 'screen'
  /** How a value reads, such as "8,012" or "3h 10m". */
  format: (value: number) => string
  /** How a value reads on the axis. */
  axisFormat: (value: number) => string
  /** Round numbers for the axis, in the units of the data. */
  axisStep: number
  unit: string
  label: string
  onOpen: (day: DayKey) => void
}) {
  const theme = useTheme()
  const { fontScale } = useWindowDimensions()
  const [width, setWidth] = useState(0)
  const [picked, setPicked] = useState<DayKey>()
  const barColor = theme.data[kind]
  const lineColor = kind === 'steps' ? theme.data.stepsLine : theme.dark ? '#ffcab5' : '#853200'
  // Only then is one bar one day, which can be averaged with its neighbors and opened.
  const isDaily = size === 'day'
  const at = buckets.findIndex(b => b.start === picked)
  const { top, step } = useMemo(() => axisFor(buckets, axisStep), [buckets, axisStep])
  const names = 34 * Math.min(fontScale, 1.3)
  const slot = Math.max(0, width - names) / Math.max(buckets.length, 1)
  const bar = Math.min(24, slot * (buckets.length > 40 ? 0.78 : 0.72))
  const y = (value: number) => TOP + (HEIGHT - TOP) * (1 - value / top)
  const x = (i: number) => names + slot * (i + 0.5)
  const line = useMemo(() => pathThrough(buckets.map((b, i) => (b.average === null ? undefined : { x: names + slot * (i + 0.5), y: TOP + (HEIGHT - TOP) * (1 - b.average / top) }))), [buckets, names, slot, top])

  const pick = (px: number) => {
    const found = buckets[Math.max(0, Math.min(buckets.length - 1, Math.floor((px - names) / slot)))]
    if (found) setPicked(found.start)
  }
  /** Whoever scrolls the page with a finger on the chart is not asking for a day. Only a tap or a finger that slides along does. */
  const finger = useRef({ x: 0, y: 0, slides: false, scrolls: false })
  const follow = ({ nativeEvent: { pageX, pageY, locationX } }: GestureResponderEvent) => {
    const [across, down] = [Math.abs(pageX - finger.current.x), Math.abs(pageY - finger.current.y)]
    if (!finger.current.slides && !finger.current.scrolls && Math.max(across, down) > 8) finger.current[across > down ? 'slides' : 'scrolls'] = true
    if (finger.current.slides) pick(locationX)
  }
  const chosen = buckets[at]
  const say = (b: Bucket | undefined) => (b ? `${bucketName(b.start, size)}, ${b.value === null ? 'no data' : `${format(b.value)} ${isDaily ? unit : `${unit} a day`}`}` : label)
  const go = (by: number) => {
    const next = buckets[at < 0 ? buckets.length - 1 : Math.max(0, Math.min(buckets.length - 1, at + by))]
    if (next) setPicked(next.start)
  }
  // Counts back from the newest bar, so the latest date always has a label.
  const every = Math.max(1, Math.ceil(buckets.length / 4))
  const labelled = buckets.flatMap((b, i) => ((buckets.length - 1 - i) % every === 0 ? [{ b, i }] : []))
  return (
    <View style={styles.chart}>
      <View
        onStartShouldSetResponder={() => true}
        onResponderGrant={({ nativeEvent: { pageX, pageY } }) => { finger.current = { x: pageX, y: pageY, slides: false, scrolls: false } }}
        onResponderMove={follow}
        onResponderRelease={event => { if (!finger.current.scrolls) pick(event.nativeEvent.locationX) }}
        onResponderTerminationRequest={() => !finger.current.slides}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={{ height: HEIGHT + 2 }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: chosen ? say(chosen) : '' }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => go(nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        {width > 0 && (
          <Svg width={width} height={HEIGHT + 2} pointerEvents="none">
            {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => <Line key={i} x1={names} x2={width} y1={y(i * step)} y2={y(i * step)} stroke={i ? (theme.dark ? '#303033' : '#e7e7e7') : theme.data.axis} strokeWidth={1} />)}
            {buckets.map((b, i) => b.value !== null && b.value > 0 && <Rect key={b.start} x={x(i) - bar / 2} width={bar} y={y(b.value)} height={HEIGHT - y(b.value)} rx={Math.min(3, bar / 3)} fill={i === at ? lineColor : barColor} />)}
            {/* Drawn twice: a wider line in the color of the card keeps the average apart from the bars behind it. */}
            {isDaily && <Path d={line} fill="none" stroke={theme.dark ? '#1c1c1e' : '#ffffff'} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />}
            {isDaily && <Path d={line} fill="none" stroke={lineColor} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
          </Svg>
        )}
        {/* A touch counts from the edge of the chart, so nothing in it takes one. */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {width > 0 && Array.from({ length: Math.round(top / step) + 1 }, (_, i) => <Text key={i} look="tiny" tone="soft" maxFontSizeMultiplier={1.3} style={[styles.value, { top: y(i * step) - 8, width: names - 6 }]}>{axisFormat(i * step)}</Text>)}
        </View>
      </View>
      <View style={styles.dates} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {width > 0 && labelled.map(({ b, i }) => {
          const isLast = i === buckets.length - 1
          return <Text key={b.start} look="tiny" tone="soft" maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.date, isLast ? styles.newest : { left: x(i) - 40 }]}>{formatDay(b.start, AXIS_DATES[size])}</Text>
        })}
      </View>
      {isDaily && (
        <View style={styles.legend}>
          <View style={styles.key}><View style={[styles.square, { backgroundColor: barColor }]} /><Text look="note" tone="soft">Each day</Text></View>
          <View style={styles.key}><View style={[styles.stroke, { backgroundColor: lineColor }]} /><Text look="note" tone="soft">7-day average</Text></View>
        </View>
      )}
      {isDaily
        ? <DayReadout day={chosen?.start} value={chosen?.value == null ? undefined : `${format(chosen.value)} ${unit}`} onOpen={onOpen} />
        : <Text look="small" tone={chosen ? 'ink' : 'soft'}>{chosen ? say(chosen) : `Tap a bar to see its ${size}.`}</Text>}
    </View>
  )
}

export function bucketTable(buckets: Bucket[], size: BucketSize, valueName: string, format: (v: number) => string): TableData {
  const head = size === 'day' ? ['Day', valueName, '7-day average'] : [size === 'week' ? 'Week' : 'Month', `${valueName} a day`, 'Days with data']
  const rows = [...buckets].reverse().map(b => [bucketName(b.start, size), b.value === null ? 'No data' : format(b.value), size === 'day' ? (b.average === null ? '' : format(b.average)) : String(b.days)])
  return { head, rows }
}

const styles = StyleSheet.create({
  chart: { gap: 8 },
  value: { position: 'absolute', left: 0 },
  dates: { height: 18 },
  date: { position: 'absolute', width: 80, textAlign: 'center' },
  newest: { right: 0, textAlign: 'right' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  square: { width: 11, height: 11, borderRadius: 3 },
  stroke: { width: 14, height: 3, borderRadius: 2 },
})
