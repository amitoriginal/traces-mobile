import { Redirect, useLocalSearchParams, useRouter } from 'expo-router'
import { TripScreen } from '../../../screens/Trip'
import { useTraces } from '../../../traces'

/** A trip, by any of its days, because its first one can change with newly loaded files. */
export default function OpenedTrip() {
  const { day } = useLocalSearchParams<{ day: string }>()
  const { model } = useTraces()
  const router = useRouter()
  const trip = model.tripOf(day)
  if (!trip) return <Redirect href="/diary" />
  return <TripScreen trip={trip} onTrip={t => router.setParams({ day: t.from })} onBack={() => router.back()} onDay={to => router.push({ pathname: '/day/[day]', params: { day: to } })} />
}
