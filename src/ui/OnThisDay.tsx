import { useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { formatDay } from '@web/data/dates'
import type { DayKey } from '@web/data/types'
import type { Model } from '@web/model'
import { onThisDay } from '@web/stats/onThisDay'
import { DayWhat } from './DayRow'
import { Card, Lines, SmallButton } from './parts'
import { Press } from './Press'
import { Text } from './Text'

/** Of more years than this, the older ones wait behind a button. */
const MOST_YEARS = 3

/**
 * What happened on a date in earlier years. Ordinary days are only worth a line below a day that someone chose to look at, where
 * they lead a year back, and not when the app opens.
 */
export function OnThisDay({ model, date, withOrdinary = false, onDay }: { model: Model; date: DayKey; withOrdinary?: boolean; onDay: (day: DayKey) => void }) {
  const memories = useMemo(() => onThisDay(model.diary(), date).filter(m => withOrdinary || !m.plain), [model, date, withOrdinary])
  const [all, setAll] = useState(false)
  if (!memories.length) return null
  return (
    <Card title="On this day" action={<Text look="small" tone="soft">{formatDay(date, { day: 'numeric', month: 'long' })}</Text>}>
      <Lines>
        {memories.slice(0, all ? undefined : MOST_YEARS).map(({ line, exact }) => (
          <Press key={line.day} onPress={() => onDay(line.day)} style={styles.row}>
            <View style={styles.year}>
              <Text look="title" maxFontSizeMultiplier={1.6}>{line.day.slice(0, 4)}</Text>
              {!exact && <Text look="note" tone="soft">{formatDay(line.day, { day: 'numeric', month: 'short' })}</Text>}
            </View>
            <DayWhat line={line} special={line.specials[0]} />
          </Press>
        ))}
      </Lines>
      {!all && memories.length > MOST_YEARS && <SmallButton title={`Show all ${memories.length} years`} onPress={() => setAll(true)} />}
    </Card>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 16, paddingVertical: 10 },
  year: { minWidth: 52 },
})
