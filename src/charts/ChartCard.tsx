import { useState, type ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { Button, Card, SmallButton } from '../ui/parts'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'

export interface TableData { head: string[]; rows: string[][] }
/** So many rows are drawn at first. A year of days would take a moment, and nobody reads it to its end. */
const ROWS = 60

function Table({ table: { head, rows } }: { table: TableData }) {
  const theme = useTheme()
  const [most, setMost] = useState(ROWS)
  const line = (cells: string[], isHead: boolean, key: string) => (
    // Each row is read in one go, every value with the name of its column.
    <View key={key} style={[styles.row, { borderBottomColor: theme.line }]} accessible accessibilityLabel={isHead ? cells.join(', ') : cells.map((cell, i) => (i ? `${head[i]}: ${cell || 'nothing'}` : cell)).join(', ')}>
      {cells.map((cell, i) => <Text key={i} look="small" tone={isHead ? 'soft' : 'ink'} style={[styles.cell, i > 0 && styles.number]}>{cell}</Text>)}
    </View>
  )
  return (
    <>
      <ScrollView horizontal contentContainerStyle={styles.wide}>
        <View style={styles.grow}>
          {line(head, true, 'head')}
          {rows.slice(0, most).map((row, i) => line(row, false, `${i} ${row[0]}`))}
        </View>
      </ScrollView>
      {rows.length > most && <Button wide title="Show more" onPress={() => setMost(most + 3 * ROWS)} />}
    </>
  )
}

/** A card with a chart. Every chart can also be read as a table. */
export function ChartCard({ title, table, note, children }: { title: string; table?: TableData; note?: ReactNode; children: ReactNode }) {
  const [asTable, setAsTable] = useState(false)
  return (
    <Card title={title} note={note} action={table && <SmallButton title={asTable ? 'Show chart' : 'Show table'} label={`${asTable ? 'Show the chart' : 'Show a table'}: ${title}`} onPress={() => setAsTable(!asTable)} />}>
      {asTable && table ? <Table table={table} /> : children}
    </Card>
  )
}

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  wide: { flexGrow: 1 },
  row: { flexDirection: 'row', gap: 14, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  cell: { flexGrow: 1, flexBasis: 92, minWidth: 84 },
  number: { textAlign: 'right', fontVariant: ['tabular-nums'] },
})
