import { Stack } from 'expo-router'
import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import { addDays, formatDay } from '@web/data/dates'
import { MARK_NAMES } from '@web/data/entries'
import type { DayKey } from '@web/data/types'
import type { Model } from '@web/model'
import { daysPerArea, inLine } from '@web/stats/areas'
import { buckets, bucketSize, changeOf, mean, weekdayPattern, weekendSplit, within, yearBefore, yearOfWeeksBefore } from '@web/stats/daily'
import type { Insight } from '@web/stats/insights'
import { counted, formatCount, formatDecimal, formatDuration, formatKm, formatThousands, knownFor } from '@web/ui/format'
import { ChartCard } from '../charts/ChartCard'
import { bucketTable, DailyBars } from '../charts/DailyBars'
import { WEEKDAYS, WeekdayBars } from '../charts/WeekdayBars'
import { YearGrid } from '../charts/YearGrid'
import { inPeriod } from '../period'
import { rangeOf, rangeOptions } from '../periods'
import { useRemembered } from '../remembered'
import { useTraces } from '../traces'
import { Choice } from '../ui/Choice'
import { HeaderMenu } from '../ui/HeaderMenu'
import { Icon, type IconName } from '../ui/Icon'
import { Page } from '../ui/Page'
import { Card, Delta, Empty, Lines, LinkRow, NamedBars, Share, Tile, Tiles } from '../ui/parts'
import { SampleNotice } from '../ui/SampleNotice'
import { Text } from '../ui/Text'
import { useTheme } from '../ui/theme'
import { useOpen } from '../ui/useOpen'
import { Cities } from './Cities'

const PARTS = { overview: 'Overview', cities: 'Cities', movement: 'Movement', screen: 'Screen' }
const VERDICTS: Record<Insight['verdict'], { icon: IconName; name: string }> = {
  clear: { icon: 'check', name: 'Stands out' }, unclear: { icon: 'same', name: 'Nothing clear' }, 'too few days': { icon: 'info', name: 'Not enough days yet' },
}
const TOP_APPS = 8
const fullDay: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }
const hours = (seconds: number) => (seconds === 0 ? '0' : `${seconds / 3600}h`)

interface PartProps { model: Model; onDay: (day: DayKey) => void }

function Finding({ insight }: { insight: Insight }) {
  const theme = useTheme()
  const { icon, name } = VERDICTS[insight.verdict]
  return (
    <View style={styles.finding} accessible accessibilityLabel={`${name}. ${insight.title}. ${insight.detail}`}>
      <View style={styles.verdict}><Icon name={icon} size={18} color={insight.verdict === 'clear' ? theme.tint : theme.soft} /></View>
      <View style={styles.grow}><Text bold>{insight.title}</Text><Text look="small" tone="soft">{insight.detail}</Text></View>
    </View>
  )
}

/** The same weeks a year earlier, for everything that is known in both years. Nothing at all before there is such a year. */
function YearBefore({ model: { period: p, steps, floors, photos, screen } }: { model: Model }) {
  const year = yearOfWeeksBefore(p)
  const rows = [
    { name: 'Steps a day', series: steps, format: formatCount, moreIsGood: true },
    { name: 'Floors a day', series: floors, format: formatDecimal, moreIsGood: true },
    { name: 'Screen time a day', series: screen, format: formatDuration },
    { name: 'Photos', series: photos, format: formatCount, isTotal: true },
  ].flatMap(({ series, isTotal, ...row }) => {
    const apart = yearBefore(series, p)
    if (!apart) return []
    const [now, then] = [apart.now, apart.then].map(value => row.format(isTotal ? value * apart.days : value))
    return [{ ...row, now, then, share: apart.now / apart.then - 1 }]
  })
  if (!rows.length) return null
  return (
    <Card title={year ? `Compared with ${year}` : 'Compared with a year earlier'} note="The same weeks in both years, with only the days that are known in both.">
      <Lines>
        {rows.map(row => (
          <View key={row.name} style={styles.versus} accessible>
            <View style={styles.grow}><Text bold>{row.name}</Text><Text look="small" tone="soft">{row.now} now, {row.then} {year ? `in ${year}` : 'then'}</Text></View>
            <Share share={row.share} moreIsGood={row.moreIsGood} />
          </View>
        ))}
      </Lines>
    </Card>
  )
}

function Overview({ model, onDay }: PartProps) {
  const { data, period: p, range, steps, distance, floors, screen, areas, areaOfDay, areaOfSave, lastPlaceDay, unfinished } = model
  const insights = model.insights()
  const size = bucketSize(p.days)
  const bars = useMemo(() => buckets(steps, p), [steps, p])
  const average = (rows: typeof steps) => {
    const values = within(rows, p).map(d => d.value)
    return values.length ? mean(values) : undefined
  }
  const [stepAverage, distanceAverage, floorAverage, screenAverage] = [steps, distance, floors, screen].map(average)
  const known = (rows: typeof steps) => knownFor(within(rows, p).length, p.days)
  const daysByArea = daysPerArea(areaOfDay, p.from, lastPlaceDay)
  // Also those where only a part of a day was spent, as on the Map.
  const visited = new Set(data.points.filter(point => point.day >= p.from && point.day <= lastPlaceDay).map(point => areaOfSave.get(point.key)))
  const main = areas.find(a => a.id === [...daysByArea].sort((a, b) => b[1] - a[1])[0]?.[0])
  return (
    <>
      <ChartCard
        title="Steps a day"
        table={bucketTable(bars, size, 'Steps', formatCount)}
        note={unfinished?.steps !== undefined && `${unfinished.isToday ? 'Today' : formatDay(unfinished.date)} until the last save: ${formatCount(unfinished.steps)} steps. Not counted in the average.`}
      >
        {stepAverage === undefined ? <Empty what="steps" /> : (
          <>
            <View>
              <Text look="huge">{formatCount(stepAverage)}</Text>
              {known(steps) ? <Text look="small" tone="soft">{known(steps)}</Text> : null}
              {range !== 'all' && <Delta change={changeOf(steps, p)} days={p.days} moreIsGood />}
            </View>
            <DailyBars buckets={bars} size={size} kind="steps" format={formatCount} axisFormat={formatThousands} axisStep={1000} unit="steps" label={`Steps, average ${formatCount(stepAverage)} a day`} onOpen={onDay} />
          </>
        )}
      </ChartCard>
      <Tiles>
        <Tile label="Distance a day" value={distanceAverage === undefined ? 'No data' : formatKm(distanceAverage)} note={known(distance)} />
        <Tile label="Floors a day" value={floorAverage === undefined ? 'No data' : formatCount(floorAverage)} note={known(floors)} />
        <Tile label="Screen time a day" value={screenAverage === undefined ? 'No data' : formatDuration(screenAverage)} note={known(screen)} />
        <Tile label="Areas visited" value={formatCount(visited.size)} note={main && `Mostly ${inLine(main)}`} />
      </Tiles>
      <YearBefore model={model} />
      <Card title="What stands out" note="Based on the last 12 months, whatever period is chosen above.">
        {insights.length ? <Lines>{insights.map(i => <Finding key={i.id} insight={i} />)}</Lines> : <Text look="small" tone="soft">This needs at least five weeks of steps.</Text>}
      </Card>
    </>
  )
}

function Movement({ model, onDay }: PartProps) {
  const { period: p, steps, lastDay, areas, areaOfDay, distance, floors, marked } = model
  const byDay = useMemo(() => new Map(steps.map(d => [d.date, d.value])), [steps])
  const shown = within(steps, p)
  // A holiday on a Wednesday says nothing about Wednesdays, so marked days stay out of the typical week.
  const usualDays = shown.filter(d => !marked.has(d.date))
  const pattern = weekdayPattern(usualDays)
  const best = [...shown].sort((a, b) => b.value - a.value).slice(0, 5)
  const placeOf = (day: string) => areas.find(a => a.id === areaOfDay.get(day))?.name
  const valueOn = (rows: typeof steps, day: string) => rows.find(r => r.date === day)?.value
  const year = within(steps, { from: addDays(lastDay, -364), to: lastDay, days: 365 })
  return (
    <>
      <ChartCard title="Every day of the last year" table={{ head: ['Day', 'Steps', 'Area'], rows: [...year].reverse().map(d => [formatDay(d.date, fullDay), formatCount(d.value), placeOf(d.date) ?? '']) }}>
        <YearGrid steps={byDay} lastDay={lastDay} placeOf={placeOf} onOpen={onDay} />
      </ChartCard>
      <ChartCard
        title="Your typical week"
        table={{ head: ['Weekday', 'Typical', 'Middle half', 'Days'], rows: pattern.map(w => [WEEKDAYS[w.weekday]!, ...(w.days ? [formatCount(w.typical), `${formatCount(w.low)} to ${formatCount(w.high)}`] : ['', '']), String(w.days)]) }}
        note={`Each bar is the middle value for that weekday. The line shows where half of those days fall.${usualDays.length < shown.length ? ' Days you marked are left out.' : ''}`}
      >
        {usualDays.length ? <WeekdayBars pattern={pattern} /> : <Empty what="steps" />}
      </ChartCard>
      <Card title="Most active days">
        {best.length ? (
          <Lines>
            {best.map(d => {
              const km = valueOn(distance, d.date)
              const floorCount = valueOn(floors, d.date)
              return <LinkRow key={d.date} title={formatDay(d.date, fullDay)} detail={[`${formatCount(d.value)} steps`, placeOf(d.date), marked.has(d.date) && MARK_NAMES[marked.get(d.date)!], km !== undefined && formatKm(km), floorCount !== undefined && counted(floorCount, 'floor')].filter(Boolean).join(' · ')} onPress={() => onDay(d.date)} />
            })}
          </Lines>
        ) : <Empty what="steps" />}
      </Card>
    </>
  )
}

function ScreenTime({ model, onDay }: PartProps) {
  const theme = useTheme()
  const { period: p, range, screen, data } = model
  const size = bucketSize(p.days)
  const bars = useMemo(() => buckets(screen, p), [screen, p])
  const shown = within(screen, p)
  if (!shown.length) return <Card title="Screen time a day"><Empty what="screen time" /></Card>

  const perApp = new Map<string, number>()
  for (const r of within(data.screen, p)) perApp.set(r.app, (perApp.get(r.app) ?? 0) + r.seconds)
  const apps = [...perApp].map(([app, seconds]) => ({ app, daily: seconds / shown.length })).sort((a, b) => b.daily - a.daily)
  // A single leftover app is shown by name instead of as "1 other app".
  const named = apps.length === TOP_APPS + 1 ? apps : apps.slice(0, TOP_APPS)
  const rest = apps.slice(named.length).reduce((sum, a) => sum + a.daily, 0)
  const top = named.map(a => ({ id: a.app, name: a.app, value: a.daily, shown: formatDuration(a.daily) }))
  if (rest > 0) top.push({ id: 'rest', name: `${apps.length - named.length} other apps`, value: rest, shown: formatDuration(rest) })
  const { weekend, weekdays } = weekendSplit(shown)
  const averageOf = (rows: typeof screen) => (rows.length ? formatDuration(mean(rows.map(d => d.value))) : 'No data')
  const average = mean(shown.map(d => d.value))
  const known = knownFor(shown.length, p.days)
  return (
    <>
      <ChartCard title="Screen time a day" table={bucketTable(bars, size, 'Screen time', formatDuration)}>
        <View>
          <Text look="huge">{formatDuration(average)}</Text>
          {known ? <Text look="small" tone="soft">{known}</Text> : null}
          {range !== 'all' && <Delta change={changeOf(screen, p)} days={p.days} />}
        </View>
        <DailyBars buckets={bars} size={size} kind="screen" format={formatDuration} axisFormat={hours} axisStep={3600} unit="on screen" label={`Screen time, average ${formatDuration(average)} a day`} onOpen={onDay} />
      </ChartCard>
      <Tiles>
        <Tile label="Weekdays" value={averageOf(weekdays)} note={weekdays.length ? counted(weekdays.length, 'day') : undefined} />
        <Tile label="Weekends" value={averageOf(weekend)} note={weekend.length ? counted(weekend.length, 'day') : undefined} />
      </Tiles>
      <ChartCard title="Most used apps" table={{ head: ['App', 'A day'], rows: apps.map(a => [a.app, formatDuration(a.daily)]) }} note={`Average over ${counted(shown.length, 'day')} with screen time.`}>
        <NamedBars bars={top} color={theme.data.screen} />
      </ChartCard>
    </>
  )
}

/** How things are now, over a period that is chosen once for all parts. */
export function TrendsScreen() {
  const { model: whole } = useTraces()
  const open = useOpen()
  const [part, setPart] = useRemembered('part')
  const [chosen, setChosen] = useRemembered('trends')
  const model = useMemo(() => (chosen ? inPeriod(whole, rangeOf(chosen)) : whole), [whole, chosen])
  const onDay = (day: DayKey) => open({ pathname: '/day/[day]', params: { day } })
  const options = rangeOptions()
  const value = String(model.range)
  return (
    <>
      <Stack.Screen options={{ title: 'Trends', headerLargeTitle: true }} />
      <HeaderMenu label="Period" shown={options.find(([key]) => key === value)?.[1] ?? ''} value={value} groups={[{ options: options.map(([key, name]) => ({ key, name })) }]} onChange={key => setChosen(key as typeof chosen)} />
      <Page>
        <SampleNotice />
        <Choice label="Trends" options={PARTS} value={part} onChange={setPart} />
        {part === 'overview' && <Overview model={model} onDay={onDay} />}
        {part === 'cities' && <Cities model={model} onDay={onDay} />}
        {part === 'movement' && <Movement model={model} onDay={onDay} />}
        {part === 'screen' && <ScreenTime model={model} onDay={onDay} />}
      </Page>
    </>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  finding: { flexDirection: 'row', gap: 12, paddingVertical: 10 },
  verdict: { paddingTop: 2 },
  versus: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
})
