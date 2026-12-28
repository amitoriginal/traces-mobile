import type { Access, Source, StepsOfDay } from '../modules/traces-collector'

/** What the phone of a test allows and has. */
export const phone = {
  folder: '',
  access: {} as Partial<Record<Source, Access>>,
  steps: [] as StepsOfDay[],
  photos: [] as string[],
  /** From which moment on photos and steps were asked for, each time. */
  photosSince: [] as number[],
  stepsSince: [] as number[],
  /** What is turned on. */
  on: new Set<Source>(),
  placesSaved: 0,
  /** What a test does while the phone still looks for its position, or for steps. */
  meanwhile: {} as { place?: () => Promise<void>; steps?: () => Promise<void>; photos?: () => Promise<void> },
}

/** Instead of the native part, which only a phone has. */
export default {
  storage: ':memory:',
  get folder() { return phone.folder },
  access: async (source: Source): Promise<Access> => phone.access[source] ?? 'unasked',
  ask: async (source: Source) => { phone.access[source] ??= 'granted' },
  isOn: (source: Source) => phone.on.has(source),
  turn: async (source: Source, on: boolean) => { if (on) phone.on.add(source); else phone.on.delete(source) },
  savePlaceNow: async () => {
    await phone.meanwhile.place?.()
    if (phone.on.has('places')) phone.placesSaved++
  },
  readSteps: async (from: number) => {
    phone.stepsSince.push(from)
    const found = phone.steps
    await phone.meanwhile.steps?.()
    return found
  },
  readPhotos: async (since: number) => {
    phone.photosSince.push(since)
    await phone.meanwhile.photos?.()
    // As on Android, which stops reading once the switch is off.
    return phone.on.has('photos') ? phone.photos : []
  },
  addListener: () => ({ remove: () => {} }),
}
