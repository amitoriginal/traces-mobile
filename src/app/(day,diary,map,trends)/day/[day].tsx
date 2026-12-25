import { useLocalSearchParams, useRouter } from 'expo-router'
import { DayScreen } from '../../../screens/Day'

/** A day that was opened from somewhere else, such as the diary, with the way back there. */
export default function OpenedDay() {
  const { day } = useLocalSearchParams<{ day: string }>()
  const router = useRouter()
  return <DayScreen day={day} onDay={to => router.setParams({ day: to })} onBack={() => router.back()} />
}
