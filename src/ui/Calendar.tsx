import { MenuView } from '@expo/ui/community/menu'
import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { daysOfMonth, formatDay, monthsOf, weekday, weekdayNames } from '@web/data/dates'
import type { DayKey } from '@web/data/types'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'
import { TOUCH, useTheme } from './theme'

const WEEKDAYS = weekdayNames('short')

/** A step to the one before or after. At the end of the row it is pale and does nothing. */
export function Arrow({ to, label, isEnd = false, onPress }: { to: 'left' | 'right'; label: string; isEnd?: boolean; onPress: () => void }) {
  const theme = useTheme()
  return <Press onPress={onPress} disabled={isEnd} accessibilityLabel={label} round={TOUCH / 2} style={[styles.arrow, isEnd && styles.end]}><Icon name={to === 'left' ? 'earlier' : 'forward'} size={18} color={theme.ink} /></Press>
}

/**
 * One month at a time, where only days with data can be chosen. The phone's own calendar can't show which days have something to
 * see, so this one is drawn.
 */
export function Calendar({ day, today, days, withMap, onPick }: { day: DayKey; today: DayKey; days: DayKey[]; withMap: Set<DayKey>; onPick: (day: DayKey) => void }) {
  const theme = useTheme()
  const [month, setMonth] = useState(day.slice(0, 7))
  const months = useMemo(() => monthsOf(days), [days])
  const hasData = useMemo(() => new Set(days), [days])
  const at = months.indexOf(month)
  const name = (m: string) => formatDay(`${m}-01`, { month: 'long', year: 'numeric' })
  // One menu for each year, or a long life of data would be a list of hundreds of months.
  const years = [...Map.groupBy(months, m => m.slice(0, 4))]
  return (
    <View style={styles.calendar}>
      <View style={styles.head}>
        <Arrow to="left" label="Earlier month" isEnd={!months[at + 1]} onPress={() => setMonth(months[at + 1]!)} />
        <MenuView
          style={styles.grow}
          actions={years.map(([year, of]) => ({ id: year, title: year, subactions: of.map(m => ({ id: m, title: name(m), state: m === month ? 'on' as const : 'off' as const })) }))}
          onPressAction={({ nativeEvent }) => { if (months.includes(nativeEvent.event)) setMonth(nativeEvent.event) }}
        >
          <View style={styles.month} accessible accessibilityRole="button" accessibilityLabel={`Month, ${name(month)}`}><Text look="head">{name(month)}</Text><Icon name="down" size={13} color={theme.soft} /></View>
        </MenuView>
        <Arrow to="right" label="Later month" isEnd={!months[at - 1]} onPress={() => setMonth(months[at - 1]!)} />
      </View>
      <View style={styles.grid}>
        {WEEKDAYS.map(w => <Text key={w} look="note" tone="soft" maxFontSizeMultiplier={1.4} style={[styles.cell, styles.center]} accessibilityElementsHidden importantForAccessibility="no">{w}</Text>)}
        {Array.from({ length: weekday(`${month}-01`) }, (_, i) => <View key={i} style={styles.cell} />)}
        {daysOfMonth(month).map((d, i) => {
          const isChosen = d === day
          return (
            <View key={d} style={styles.cell}>
              <Press
                onPress={() => onPick(d)}
                disabled={!hasData.has(d)}
                accessibilityLabel={`${formatDay(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${withMap.has(d) ? ', with a map' : ''}`}
                accessibilityState={{ selected: isChosen }}
                round={TOUCH / 2}
                style={[styles.day, isChosen && { backgroundColor: theme.tint }]}
              >
                <Text bold={d === today || isChosen} maxFontSizeMultiplier={1.5} tone={d === today ? 'tint' : 'ink'} style={[!hasData.has(d) && styles.end, isChosen && { color: theme.onTint }]}>{i + 1}</Text>
                <View style={[styles.dot, withMap.has(d) && { backgroundColor: isChosen ? theme.onTint : theme.data.places }]} />
              </Press>
            </View>
          )
        })}
      </View>
      <Text look="note" tone="soft">Days with a dot have a map.</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  arrow: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  end: { opacity: 0.35 },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  calendar: { gap: 8, padding: 4 },
  head: { flexDirection: 'row', alignItems: 'center' },
  month: { minHeight: TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center' },
  day: { width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3 },
})
