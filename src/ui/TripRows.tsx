import type { DayKey } from '@web/data/types'
import type { Model } from '@web/model'
import { lengthOf, type Trip } from '@web/stats/cities'
import { tripTitle, type DiaryDay } from '@web/stats/diary'
import { counted, formatTripDays } from '@web/ui/format'
import { Lines, LinkRow } from './parts'

/** Trips as a list, each with its days and photos. */
export function TripRows({ trips, diary, model, onTrip }: { trips: Trip[]; diary: DiaryDay[]; model: Pick<Model, 'areas' | 'areaOfDay'>; onTrip: (trip: Trip) => void }) {
  const photos = new Map<DayKey, number>()
  for (const { trip, photos: count } of diary) if (trip) photos.set(trip.from, (photos.get(trip.from) ?? 0) + count)
  return (
    <Lines>
      {trips.map(t => (
        <LinkRow key={t.from} title={tripTitle(t, model)} detail={[formatTripDays(t), counted(lengthOf(t), 'day'), photos.get(t.from) && counted(photos.get(t.from)!, 'photo')].filter(Boolean).join(' · ')} onPress={() => onTrip(t)} />
      ))}
    </Lines>
  )
}
