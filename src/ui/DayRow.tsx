import { StyleSheet, View } from 'react-native'
import { formatDay, weekday, weekdayNames } from '@web/data/dates'
import { MARK_NAMES } from '@web/data/entries'
import type { DayKey } from '@web/data/types'
import { areaList } from '@web/stats/areas'
import type { DiaryDay } from '@web/stats/diary'
import type { Special } from '@web/stats/special'
import { formatCount, listed } from '@web/ui/format'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'
import { useTheme } from './theme'

/** Made once, because a diary can hold thousands of days. */
const WEEKDAYS = weekdayNames('short')
/** Of more names than this the rest is only counted, so every day stays a short line. */
const MOST_NAMED = 4

/** What made a day different, behind a star. In a row that can be tapped, it is a part of what the row says, and no thing of its own. */
export function Starred({ title, detail, inRow = false }: { title: string; detail?: string; inRow?: boolean }) {
  const theme = useTheme()
  return (
    <View style={styles.star} {...(!inRow && { accessible: true, accessibilityLabel: [title, detail].filter(Boolean).join(', ') })}>
      <View style={styles.starIcon}><Icon name="star" size={14} color={theme.ink} /></View>
      <View style={styles.grow}>
        <Text look="small" bold={Boolean(detail)}>{title}</Text>
        {detail ? <Text look="small" tone="soft">{detail}</Text> : null}
      </View>
    </View>
  )
}

/** What a day was, in a few short lines: where it was spent, its named places, its numbers, and what the person wrote. */
export function DayWhat({ line, special, also = [] }: { line: DiaryDay; special?: Special; also?: string[] }) {
  const theme = useTheme()
  const { areas, places, record, photos, note, mark } = line
  const where = areaList(areas, MOST_NAMED)
  const named = listed(places.map(p => p.name), MOST_NAMED)
  const facts = [
    record?.steps !== undefined && `${formatCount(record.steps)} ${record.inProgress ? 'steps so far' : 'steps'}`,
    photos > 0 && `${formatCount(photos)} ${photos === 1 ? 'photo' : 'photos'}`,
    ...also,
  ].filter(Boolean).join(' · ')
  return (
    <View style={styles.grow}>
      {(where || mark) && (
        <View style={styles.where}>
          {where ? <Text bold>{where}</Text> : null}
          {mark && <Text look="note" bold style={[styles.mark, { backgroundColor: theme.wash, color: theme.onWash }]}>{MARK_NAMES[mark]}</Text>}
        </View>
      )}
      {named ? <Text look="small">{named}</Text> : null}
      {facts ? <Text look="small" tone="soft">{facts}</Text> : null}
      {special && <Starred title={special.title} inRow />}
      {note ? <Text look="small" numberOfLines={3} style={[styles.quote, { borderLeftColor: theme.line }]}>{note}</Text> : null}
      {!where && !mark && !named && !facts && !note && <Text look="small" tone="soft">No places or steps</Text>}
    </View>
  )
}

/** One day as a line of the diary. Below the heading of a month the weekday says enough, and elsewhere the month does. */
export function DayRow({ line, special = line.specials[0], also, withMonth = false, onDay }: { line: DiaryDay; special?: Special; also?: string[]; withMonth?: boolean; onDay: (day: DayKey) => void }) {
  const { day } = line
  return (
    <Press onPress={() => onDay(day)} accessibilityLabel={undefined} style={styles.row}>
      <View style={styles.date}>
        <Text look="note" tone="soft" maxFontSizeMultiplier={1.6}>{withMonth ? formatDay(day, { month: 'short' }) : WEEKDAYS[weekday(day)]}</Text>
        <Text look="title" maxFontSizeMultiplier={1.6}>{Number(day.slice(8))}</Text>
      </View>
      <DayWhat line={line} special={special} also={also} />
    </Press>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: 1 },
  row: { flexDirection: 'row', gap: 14, paddingVertical: 12 },
  date: { minWidth: 40, alignItems: 'center' },
  where: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  mark: { borderRadius: 8, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 1 },
  star: { flexDirection: 'row', gap: 7, marginTop: 2 },
  starIcon: { height: 20, justifyContent: 'center' },
  quote: { borderLeftWidth: 2, paddingLeft: 10, marginTop: 4 },
})
