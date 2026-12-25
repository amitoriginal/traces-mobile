import { useLocalSearchParams, useRouter } from 'expo-router'
import { yearsOf } from '@web/stats/diary'
import { YearScreen } from '../../../screens/Year'
import { useTraces } from '../../../traces'
import { Gone } from '../../../ui/Gone'
import { useOpen } from '../../../ui/useOpen'

export default function OpenedYear() {
  const { year } = useLocalSearchParams<{ year: string }>()
  const { model } = useTraces()
  const router = useRouter()
  const open = useOpen()
  if (!yearsOf(model.daysWithData).includes(year)) return <Gone />
  return (
    <YearScreen
      year={year}
      onYear={to => router.setParams({ year: to })}
      onBack={() => router.back()}
      onDay={day => open({ pathname: '/day/[day]', params: { day } })}
      onTrip={trip => open({ pathname: '/trip/[day]', params: { day: trip.from } })}
      onPlace={({ kind, id }) => open({ pathname: '/place/[kind]/[id]', params: { kind, id } })}
    />
  )
}
