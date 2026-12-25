import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { yearsOf } from '@web/stats/diary'
import { YearScreen } from '../../../screens/Year'
import { useTraces } from '../../../traces'

export default function OpenedYear() {
  const { year } = useLocalSearchParams<{ year: string }>()
  const { model } = useTraces()
  const router = useRouter()
  if (!yearsOf(model.daysWithData).includes(year)) return <Redirect href="/diary" />
  return (
    <YearScreen
      year={year}
      onYear={to => router.setParams({ year: to })}
      onBack={() => router.back()}
      onDay={day => router.push({ pathname: '/day/[day]', params: { day } })}
      onTrip={trip => router.push({ pathname: '/trip/[day]', params: { day: trip.from } })}
      onPlace={({ kind, id }) => router.push({ pathname: '/place/[kind]/[id]', params: { kind, id } })}
    />
  )
}
