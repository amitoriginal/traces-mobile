import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native'
import Svg, { Rect } from 'react-native-svg'
import { addDays, formatDay, weekStart } from '@web/data/dates'
import type { DayKey } from '@web/data/types'
import { formatCount } from '@web/ui/format'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { DayReadout } from './DayReadout'

const LEVELS = [2500, 5000, 7500, 10000]
const LEVEL_NAMES = [...LEVELS.map((limit, i) => `${i ? 'to' : 'under'} ${formatCount(limit)}`), 'more']
const levelOf = (steps: number) => LEVELS.filter(limit => steps >= limit).length
const [SQUARE, SPACE] = [17, 4]
const STEP = SQUARE + SPACE

/** One square per day for the last year, darker (or brighter, in dark mode) for more steps. */
export function YearGrid({ steps, lastDay, placeOf, onOpen }: { steps: Map<DayKey, number>; lastDay: DayKey; placeOf: (day: DayKey) => string | undefined; onOpen: (day: DayKey) => void }) {
  const theme = useTheme()
  const { fontScale } = useWindowDimensions()
  const [picked, setPicked] = useState<DayKey>()
  const scroller = useRef<ScrollViewInstance>(null)
  const first = weekStart(addDays(lastDay, -364))
  // Falls back to the newest day, also when loading new files moves the picked one out of view.
  const chosen = picked && picked >= first && picked <= lastDay ? picked : lastDay
  const weeks = useMemo(() => {
    const found: DayKey[] = []
    for (let day = first; day <= lastDay; day = addDays(day, 7)) found.push(day)
    return found
  }, [first, lastDay])
  const empty = theme.dark ? '#2c2c2f' : '#ededf0'
  const ink = theme.dark ? '#efefef' : '#191919'
  // Starts at the newest week. The others are a swipe away.
  useEffect(() => { scroller.current?.scrollToEnd({ animated: false }) }, [lastDay])

  const value = steps.get(chosen)
  const say = (day: DayKey) => { const count = steps.get(day); return `${formatDay(day)}, ${count === undefined ? 'no data' : `${formatCount(count)} steps`}` }
  const go = (by: number) => { const next = addDays(chosen, by); if (next >= first && next <= lastDay) setPicked(next) }
  const months = 16 * Math.min(fontScale, 1.4)
  return (
    <>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => { if (!picked) scroller.current?.scrollToEnd({ animated: false }) }}>
        <Pressable
          onPress={({ nativeEvent: { locationX, locationY } }) => {
            const day = addDays(first, Math.floor(locationX / STEP) * 7 + Math.max(0, Math.min(6, Math.floor((locationY - months) / STEP))))
            if (day <= lastDay) setPicked(day)
          }}
          accessibilityRole="adjustable"
          accessibilityLabel="Steps for each day of the last year"
          accessibilityValue={{ text: say(chosen) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={({ nativeEvent }) => go(nativeEvent.actionName === 'increment' ? 1 : -1)}
          style={{ width: weeks.length * STEP, height: months + 7 * STEP }}
        >
          {/* A touch counts from the edge of the chart, so nothing in it takes one. */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {weeks.map((week, i) => (i === 0 || week.slice(0, 7) !== weeks[i - 1]!.slice(0, 7)) && i < weeks.length - 1 && <Text key={week} look="tiny" tone="soft" maxFontSizeMultiplier={1.4} style={[styles.month, { left: i * STEP }]}>{formatDay(week, { month: 'short' })}</Text>)}
          </View>
          <Svg width={weeks.length * STEP} height={7 * STEP} style={{ marginTop: months }} pointerEvents="none">
            {weeks.flatMap((week, i) => Array.from({ length: 7 }, (_, k) => {
              const day = addDays(week, k)
              if (day > lastDay) return null
              const count = steps.get(day)
              const isChosen = day === chosen
              return <Rect key={day} x={i * STEP + (isChosen ? 1 : 0)} y={k * STEP + (isChosen ? 1 : 0)} width={SQUARE - (isChosen ? 2 : 0)} height={SQUARE - (isChosen ? 2 : 0)} rx={4} fill={count === undefined ? empty : theme.data.heat[levelOf(count)]} stroke={isChosen ? ink : undefined} strokeWidth={isChosen ? 2 : 0} />
            }))}
          </Svg>
        </Pressable>
      </ScrollView>
      <View style={styles.key} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {LEVEL_NAMES.map((name, i) => <View key={name} style={styles.level}><View style={[styles.square, { backgroundColor: theme.data.heat[i] }]} /><Text look="tiny" tone="soft">{name}</Text></View>)}
      </View>
      <DayReadout day={chosen} value={value === undefined ? undefined : `${formatCount(value)} steps`} place={placeOf(chosen)} onOpen={onOpen} />
    </>
  )
}

const styles = StyleSheet.create({
  month: { position: 'absolute', top: 0, width: 60 },
  key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  square: { width: 11, height: 11, borderRadius: 3 },
})
