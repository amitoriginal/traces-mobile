import { useLocalSearchParams, useRouter } from 'expo-router'
import { TripScreen } from '../../../screens/Trip'
import { useTraces } from '../../../traces'
import { Gone } from '../../../ui/Gone'
import { useOpen } from '../../../ui/useOpen'

/** A trip, by any of its days, because its first one can change with newly loaded files. */
export default function OpenedTrip() {
  const { day } = useLocalSearchParams<{ day: string }>()
  const { model } = useTraces()
  const router = useRouter()
  const open = useOpen()
  const trip = model.tripOf(day)
  if (!trip) return <Gone />
  return <TripScreen trip={trip} onTrip={t => router.setParams({ day: t.from })} onBack={() => router.back()} onDay={to => open({ pathname: '/day/[day]', params: { day: to } })} />
}
