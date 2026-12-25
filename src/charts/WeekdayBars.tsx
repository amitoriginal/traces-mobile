import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { weekdayNames } from '@web/data/dates'
import type { WeekdayStat } from '@web/stats/daily'
import { counted, formatCount } from '@web/ui/format'
import { Press } from '../ui/Press'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'

export const WEEKDAYS = weekdayNames('long')
const SHORT = weekdayNames('short')
/** With fewer days than this, there is no typical one yet. */
const FEW = 3
const HEIGHT = 150

/** A bar for the typical value of each weekday, with a line for the middle half of those days. */
export function WeekdayBars({ pattern }: { pattern: WeekdayStat[] }) {
  const theme = useTheme()
  const busiest = pattern.reduce((best, w) => (w.typical > best.typical ? w : best))
  const [chosen, setChosen] = useState<number>()
  const top = Math.max(...pattern.map(w => w.high), 1) * 1.04
  const height = (value: number) => (value / top) * HEIGHT
  const shown = pattern[chosen ?? busiest.weekday] ?? busiest
  return (
    <>
      <View style={styles.week}>
        {pattern.map(w => {
          const isShown = w.weekday === shown.weekday
          return (
            <Press key={w.weekday} onPress={() => setChosen(w.weekday)} accessibilityState={{ selected: isShown }} accessibilityLabel={`${WEEKDAYS[w.weekday]}, ${w.days ? `${w.days >= FEW ? 'typically ' : ''}${formatCount(w.typical)} steps` : 'no data'}`} style={styles.day}>
              <View style={styles.column}>
                {w.days > 0 && <View style={[styles.bar, { height: height(w.typical), backgroundColor: theme.data.steps, opacity: isShown ? 1 : 0.5 }]} />}
                {w.days > 0 && <View style={[styles.spread, { bottom: height(w.low), height: Math.max(2, height(w.high - w.low)), backgroundColor: theme.data.stepsLine }]} />}
              </View>
              <Text look="note" tone={isShown ? 'ink' : 'soft'} bold={isShown} maxFontSizeMultiplier={1.3} numberOfLines={1}>{SHORT[w.weekday]}</Text>
            </Press>
          )
        })}
      </View>
      <Text look="small" accessibilityLiveRegion="polite">
        {shown.days >= FEW ? <><Text look="small" bold>{WEEKDAYS[shown.weekday]}: typically {formatCount(shown.typical)} steps.</Text> Half of those {shown.days} days were between {formatCount(shown.low)} and {formatCount(shown.high)}.</>
          : shown.days ? <><Text look="small" bold>{WEEKDAYS[shown.weekday]}: {formatCount(shown.typical)} steps,</Text> from only {counted(shown.days, 'day')} so far.</>
            : `No data for ${WEEKDAYS[shown.weekday]}.`}
      </Text>
    </>
  )
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row' },
  day: { flex: 1, alignItems: 'center', gap: 6 },
  column: { height: HEIGHT, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: '62%', borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  spread: { position: 'absolute', width: 3, borderRadius: 2 },
})
