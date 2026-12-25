import { useLocalSearchParams } from 'expo-router'
import type { PlaceRef } from '@web/stats/diary'
import { DiaryScreen, nameOfPlace } from '../../../../screens/Diary'
import { useTraces } from '../../../../traces'
import { Gone } from '../../../../ui/Gone'

/** The days at one area or one single place. */
export default function PlaceDays() {
  const { kind, id } = useLocalSearchParams<{ kind: PlaceRef['kind']; id: string }>()
  const { model } = useTraces()
  return nameOfPlace(model, { kind, id }) === undefined ? <Gone /> : <DiaryScreen place={{ kind, id }} />
}
