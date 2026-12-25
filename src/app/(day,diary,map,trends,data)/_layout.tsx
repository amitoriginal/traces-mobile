import { Stack } from 'expo-router'

export const unstable_settings = {
  anchor: 'index',
  diary: { anchor: 'diary' },
  map: { anchor: 'map' },
  trends: { anchor: 'trends' },
  data: { anchor: 'data' },
}

export default function TabStack() {
  return <Stack />
}
