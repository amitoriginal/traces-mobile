import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Svg, { Rect } from 'react-native-svg'
import { addDays, DAY_MINUTES, formatClock, formatDay, isWeekend } from '@web/data/dates'
import type { DayKey } from '@web/data/types'
import { partsWithin, startOf, type Part, type Whereabouts } from '@web/stats/cities'
import { Press } from '../ui/Press'
import { Text } from '../ui/Text'
import { useTheme, type Theme } from '../ui/theme'

const WEEK_MINUTES = 7 * DAY_MINUTES
const DAYS = [0, 1, 2, 3, 4, 5, 6]
/** Room for the name of a month or a day at the left of a line. */
const NAMES = 62

export const colorOfPlace = (theme: Theme, where: Whereabouts) => theme.data[where === 'elsewhere' ? 'away' : where]
const emptyOf = (theme: Theme) => (theme.dark ? '#2c2c2f' : '#ededf0')

/** Time from left to right. A city fills the height, and the way between two is a thin line, so it needs no color to be told apart. */
export function Strip({ parts, span = DAY_MINUTES, height = 18 }: { parts: Pick<Part, 'from' | 'to' | 'where'>[]; span?: number; height?: number }) {
  const theme = useTheme()
  return (
    <View style={[styles.strip, { height, backgroundColor: emptyOf(theme) }]}>
      {parts.map(p => {
        const thin = p.where === 'way'
        return <View key={`${p.from}-${p.where}`} style={[styles.part, { left: `${(p.from / span) * 100}%`, width: `${((p.to - p.from) / span) * 100}%`, backgroundColor: colorOfPlace(theme, p.where) }, thin && { top: height * 0.38, bottom: height * 0.38 }]} />
      })}
    </View>
  )
}

/** The hours below a day. */
export const Hours = ({ inset = 0 }: { inset?: number }) => (
  <View style={[styles.hours, { marginLeft: inset }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {[0, 6, 12, 18].map(h => <Text key={h} look="tiny" tone="soft" maxFontSizeMultiplier={1.2} style={styles.hour}>{formatClock(h * 60)}</Text>)}
  </View>
)

/** One line for each week, from Monday to Sunday, the newest on top. A tap chooses the closest one. */
export function WeekLines({ weeks, parts, chosen, onChoose }: { weeks: DayKey[]; parts: Part[]; chosen: DayKey; onChoose: (week: DayKey) => void }) {
  const theme = useTheme()
  const [width, setWidth] = useState(0)
  const line = weeks.length > 27 ? 7 : weeks.length > 14 ? 11 : 15
  const month = (week: DayKey) => formatDay(week, { month: 'short' })
  const ink = theme.dark ? '#efefef' : '#191919'
  return (
    // Hidden from screen readers, because the buttons and the days below say the same one week at a time.
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.lines}>
      <View style={styles.weekdays}>{DAYS.map(d => <Text key={d} look="tiny" tone="soft" maxFontSizeMultiplier={1.2} style={styles.weekday}>{formatDay(addDays(weeks[0]!, d), { weekday: 'short' })}</Text>)}</View>
      <Pressable
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width - NAMES)}
        onPress={({ nativeEvent }) => onChoose(weeks[Math.max(0, Math.min(weeks.length - 1, Math.floor(nativeEvent.locationY / line)))]!)}
        style={{ height: weeks.length * line }}
      >
        {/* A touch counts from the edge of the chart, so nothing in it takes one. */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {weeks.map((week, i) => (i === 0 || month(week) !== month(weeks[i - 1]!)) && <Text key={week} look="tiny" tone="soft" maxFontSizeMultiplier={1.2} style={[styles.month, { top: i * line - 1 }]}>{month(week)}</Text>)}
        </View>
        {width > 0 && (
          <Svg width={width} height={weeks.length * line} style={styles.drawing} pointerEvents="none">
            {weeks.flatMap((week, i) => [
              <Rect key={week} x={0} y={i * line + 1} width={width} height={line - 2} rx={2} fill={emptyOf(theme)} />,
              ...partsWithin(parts, startOf(week), startOf(week) + WEEK_MINUTES).map(p => {
                const [from, long] = [(p.from / WEEK_MINUTES) * width, ((p.to - p.from) / WEEK_MINUTES) * width]
                const thin = p.where === 'way'
                return <Rect key={`${week} ${p.from}`} x={from} y={i * line + (thin ? line / 2 - 1.5 : 1)} width={Math.max(1, long - 0.7)} height={thin ? 3 : line - 2} rx={thin ? 1 : 2} fill={colorOfPlace(theme, p.where)} />
              }),
            ])}
            <Rect x={1} y={weeks.indexOf(chosen) * line} width={width - 2} height={line} rx={4} fill="none" stroke={ink} strokeWidth={2} />
          </Svg>
        )}
      </Pressable>
    </View>
  )
}

/** The seven days of one week, each from midnight to midnight. */
export function WeekDays({ week, parts, nameOf, onOpen, hasDay }: { week: DayKey; parts: Part[]; nameOf: (part: Part) => string; onOpen: (day: DayKey) => void; hasDay: (day: DayKey) => boolean }) {
  return (
    <View>
      {DAYS.map(d => {
        const day = addDays(week, d)
        const told = partsWithin(parts, startOf(day), startOf(day) + DAY_MINUTES)
        const text = told.map(p => `${nameOf(p)} ${p.to - p.from === DAY_MINUTES ? 'all day' : `${formatClock(p.from)} to ${formatClock(p.to % DAY_MINUTES)}`}`).join(', ')
        const name = `${formatDay(day, { weekday: 'short' })} ${Number(day.slice(8))}`
        return (
          <Press key={day} onPress={() => onOpen(day)} disabled={!hasDay(day)} accessibilityLabel={`${name} ${formatDay(day, { month: 'long' })}: ${text || 'no places saved'}`} style={styles.day}>
            <Text look="small" bold={isWeekend(day)} tone={isWeekend(day) ? 'ink' : 'soft'} maxFontSizeMultiplier={1.3} numberOfLines={1} style={styles.dayName}>{name}</Text>
            <View style={styles.grow}><Strip parts={told} /></View>
          </Press>
        )
      })}
      <Hours inset={NAMES} />
    </View>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  strip: { borderRadius: 5, overflow: 'hidden' },
  part: { position: 'absolute', top: 0, bottom: 0, minWidth: 1 },
  hours: { flexDirection: 'row', marginTop: 4 },
  hour: { width: '25%' },
  lines: { gap: 4 },
  weekdays: { flexDirection: 'row', marginLeft: NAMES },
  weekday: { flex: 1, textAlign: 'center' },
  month: { position: 'absolute', left: 0, width: NAMES - 6 },
  drawing: { position: 'absolute', left: NAMES, top: 0 },
  day: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  dayName: { width: NAMES },
})
