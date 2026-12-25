import { useLocalSearchParams } from 'expo-router'
import type { PlaceRef } from '@web/stats/diary'
import { DiaryScreen } from '../../../../screens/Diary'

/** The days at one area or one single place. */
export default function PlaceDays() {
  const { kind, id } = useLocalSearchParams<{ kind: PlaceRef['kind']; id: string }>()
  return <DiaryScreen place={{ kind, id }} />
}
