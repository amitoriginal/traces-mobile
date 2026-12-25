import type { Access, Source, StepsOfDay } from '../modules/traces-collector'

/** What the phone of a test allows and has. */
export const phone = {
  folder: '',
  access: {} as Partial<Record<Source, Access>>,
  steps: [] as StepsOfDay[],
  photos: [] as string[],
  /** From which moment on photos were asked for, each time. */
  photosSince: [] as number[],
  savesPlaces: false,
  placesSaved: 0,
}

/** Instead of the native part, which only a phone has. */
export default {
  storage: ':memory:',
  get folder() { return phone.folder },
  access: async (source: Source): Promise<Access> => phone.access[source] ?? 'unasked',
  ask: async (source: Source) => { phone.access[source] ??= 'granted' },
  savePlaces: async (on: boolean) => { phone.savesPlaces = on },
  savePlaceNow: async () => { phone.placesSaved++ },
  readSteps: async () => phone.steps,
  readPhotos: async (since: number) => {
    phone.photosSince.push(since)
    return phone.photos
  },
  addListener: () => ({ remove: () => {} }),
}
