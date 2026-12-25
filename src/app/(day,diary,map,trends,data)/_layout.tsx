import { Stack } from 'expo-router'
import { Platform } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { HAS_GLASS } from '../../ui/Glass'
import { useTheme } from '../../ui/theme'

export const unstable_settings = {
  anchor: 'index',
  diary: { anchor: 'diary' },
  map: { anchor: 'map' },
  trends: { anchor: 'trends' },
  data: { anchor: 'data' },
}

/** A page with a map over the full width has its own way back on the map. */
const onMap = (name: string, title: string) => ({ name, options: { title, headerShown: false } })
const page = (name: string, title: string) => ({ name, options: { title } })
const DAY = onMap('day/[day]', 'Day')
const FROM_DIARY = [DAY, onMap('trip/[day]', 'Trip'), onMap('year/[year]', 'Year')]
const PAGES = {
  '(day)': [onMap('index', 'Day'), ...FROM_DIARY],
  '(diary)': [page('diary', 'Diary'), ...FROM_DIARY],
  '(map)': [onMap('map', 'Map'), page('map-list', 'On the map'), onMap('name-places', 'Name places'), ...FROM_DIARY],
  '(trends)': [page('trends', 'Trends'), DAY],
  '(data)': [page('data', 'Data'), page('files', 'Files'), page('entries', 'Names and notes'), page('settings', 'Settings'), page('about', 'About Traces'), page('shortcuts', 'Shortcuts')],
}

/** The pages of one tab, one on top of the other. Each tab keeps its own, and a swipe from the edge leads back. */
export default function TabStack({ segment }: { segment: keyof typeof PAGES }) {
  const theme = useTheme()
  return (
    // Its own, because inside of a tab the bar of the tabs counts as an edge, too.
    <SafeAreaProvider>
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: theme.page },
          headerTintColor: theme.ink as string,
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          ...(Platform.OS === 'ios'
            // Since iOS 26, a page runs on below its title, and the system keeps the title readable.
            ? { headerTransparent: true, headerLargeTitleShadowVisible: false, ...(HAS_GLASS ? {} : { headerBlurEffect: 'systemChromeMaterial' as const }) }
            : { headerStyle: { backgroundColor: theme.page as string } }),
        }}
      >
        {PAGES[segment].map(({ name, options }) => <Stack.Screen key={name} name={name} options={options} />)}
      </Stack>
    </SafeAreaProvider>
  )
}
