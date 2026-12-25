import type { ReactNode } from 'react'
import { StyleSheet, View, type ColorValue, type StyleProp, type ViewStyle } from 'react-native'
import { counted } from '@web/ui/format'
import type { Change } from '@web/stats/daily'
import { formatPercent } from '@web/ui/format'
import { Icon } from './Icon'
import { Press } from './Press'
import { Text } from './Text'
import { GAP, INSIDE, ROUND, TOUCH, useTheme } from './theme'

/** A piece of paper on the page. Everything that isn't a map lies on one. */
export function Card({ title, action, note, children, style }: { title?: string; action?: ReactNode; note?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme()
  return (
    <View style={[styles.card, { backgroundColor: theme.card }, style]}>
      {(title || action) && (
        <View style={styles.cardHead}>
          {title ? <Text look="head" accessibilityRole="header" style={styles.cardTitle}>{title}</Text> : <View style={styles.grow} />}
          {action}
        </View>
      )}
      {children}
      {note && <Text look="note" tone="soft" style={styles.cardNote}>{note}</Text>}
    </View>
  )
}

/** Things below each other with a fine line between them. */
export function Lines({ children, inset = 0 }: { children: ReactNode[]; inset?: number }) {
  const theme = useTheme()
  const shown = children.filter(child => child !== false && child !== null && child !== undefined)
  return shown.map((child, i) => (
    <View key={i}>
      {i > 0 && <View style={{ height: StyleSheet.hairlineWidth, marginLeft: inset, backgroundColor: theme.line }} />}
      {child}
    </View>
  ))
}

/** A line that leads somewhere, with an arrow at its end. */
export function LinkRow({ title, detail, onPress, label, children, strong = true }: { title: string; detail?: string; onPress: () => void; label?: string; children?: ReactNode; strong?: boolean }) {
  const theme = useTheme()
  return (
    <Press onPress={onPress} accessibilityLabel={label ?? [title, detail].filter(Boolean).join(', ')} style={styles.link}>
      <View style={styles.grow}>
        <Text bold={strong}>{title}</Text>
        {detail ? <Text look="small" tone="soft">{detail}</Text> : null}
        {children}
      </View>
      <Icon name="forward" size={14} color={theme.soft} />
    </Press>
  )
}

/** `main` is the one button that a page is about, and there is only one of it. `danger` is for what can't be taken back. */
export function Button({ title, onPress, main = false, danger = false, disabled, wide = false, label }: { title: string; onPress: () => void; main?: boolean; danger?: boolean; disabled?: boolean; wide?: boolean; label?: string }) {
  const theme = useTheme()
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityLabel={label ?? title} round={100} style={[styles.button, wide && styles.wide, { backgroundColor: main ? theme.tint : theme.wash }, disabled && styles.off]}>
      <Text bold style={[styles.center, { color: main ? theme.onTint : danger ? theme.critical : theme.onWash }]}>{title}</Text>
    </Press>
  )
}

/** A small button next to a title or below a text. */
export function SmallButton({ title, onPress, label }: { title: string; onPress: () => void; label?: string }) {
  const theme = useTheme()
  return (
    <Press onPress={onPress} accessibilityLabel={label ?? title} hitSlop={8} round={100} style={[styles.smallButton, { backgroundColor: theme.wash }]}>
      <Text look="small" bold style={{ color: theme.onWash }}>{title}</Text>
    </Press>
  )
}

/** Numbers side by side, each with what it means below it. */
export const Facts = ({ facts }: { facts: string[][] }) => (
  <View style={styles.facts}>
    {facts.map(([value, meaning]) => (
      <View key={meaning} style={styles.fact} accessible accessibilityLabel={`${value} ${meaning}`}>
        <Text look="title">{value}</Text>
        <Text look="note" tone="soft">{meaning}</Text>
      </View>
    ))}
  </View>
)

export function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  const theme = useTheme()
  return (
    <View style={[styles.tile, { backgroundColor: theme.card }]} accessible accessibilityLabel={[label, value, note].filter(Boolean).join(', ')}>
      <Text look="note" tone="soft">{label}</Text>
      <Text look="title">{value}</Text>
      {note ? <Text look="note" tone="soft">{note}</Text> : null}
    </View>
  )
}

/** A bar that shows how much something is of the most there is. */
export function Track({ share, color, height = 8 }: { share: number; color: ColorValue; height?: number }) {
  const theme = useTheme()
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: theme.wash, overflow: 'hidden' }}>
      <View style={{ height, borderRadius: height / 2, width: `${Math.max(0, Math.min(1, share)) * 100}%`, backgroundColor: color }} />
    </View>
  )
}

export interface NamedBar { id: string; name: string; value: number; shown: string; color?: ColorValue }

export function NamedBars({ bars, color }: { bars: NamedBar[]; color: ColorValue }) {
  const most = Math.max(...bars.map(b => b.value), 1)
  return bars.map(bar => (
    <View key={bar.id} style={styles.bar} accessible accessibilityLabel={`${bar.name}, ${bar.shown}`}>
      <Split left={bar.name} right={bar.shown} />
      <Track share={bar.value / most} color={bar.color ?? color} />
    </View>
  ))
}

/** Something at the left and its value at the right. With large text, the value goes below. */
export const Split = ({ left, right, bold = true }: { left: string; right: string; bold?: boolean }) => (
  <View style={styles.split}><Text look="small" style={styles.shrink}>{left}</Text><Text look="small" bold={bold}>{right}</Text></View>
)

/** A change in percent, such as "▼ 26%". Only green where more is clearly better. */
export function Share({ share, moreIsGood = false }: { share: number; moreIsGood?: boolean }) {
  const isFlat = Math.round(share * 100) === 0
  return <Text look="small" bold tone={share > 0 && !isFlat && moreIsGood ? 'good' : 'ink'}>{isFlat ? 'No change' : `${share > 0 ? '▲' : '▼'} ${formatPercent(share)}`}</Text>
}

/** The change against an earlier time, below the number of the chosen period. */
export const Delta = ({ change, days, moreIsGood }: { change?: Change; days: number; moreIsGood?: boolean }) => (change
  ? <Text look="small" tone="soft"><Share share={change.share} moreIsGood={moreIsGood} /> from {change.from}</Text>
  : <Text look="small" tone="soft">Not enough data to compare with the {counted(days, 'day')} before</Text>)

export const Empty = ({ what }: { what: string }) => <Text look="small" tone="soft">No {what} in this period. Choose a longer period, or load more files.</Text>

const styles = StyleSheet.create({
  card: { borderRadius: ROUND, borderCurve: 'continuous', padding: INSIDE, gap: 10 },
  cardHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 32 },
  // With large text, the button next to it goes below. If the title could also grow, the layout would take its width for nothing and
  // squeeze it next to the button instead, in the middle of a word.
  cardTitle: { flexShrink: 1 },
  cardNote: { marginTop: 2 },
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
  center: { textAlign: 'center' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: TOUCH, paddingVertical: 11 },
  button: { minHeight: 50, paddingHorizontal: 22, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  wide: { alignSelf: 'stretch' },
  off: { opacity: 0.45 },
  smallButton: { minHeight: 34, paddingHorizontal: 14, paddingVertical: 6, justifyContent: 'center' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  fact: { width: '50%', paddingRight: 8 },
  tile: { flexGrow: 1, flexBasis: '45%', borderRadius: ROUND - 4, borderCurve: 'continuous', padding: INSIDE, gap: 2 },
  bar: { gap: 6 },
  split: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 },
})

/** Tiles side by side, as many as fit. */
export const Tiles = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>{children}</View>
