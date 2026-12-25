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

/** The pages of one tab, one on top of the other. Each tab keeps its own, and a swipe from the edge leads back. */
export default function TabStack() {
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
        <Stack.Screen name="index" options={{ headerShown: false, title: 'Day' }} />
        <Stack.Screen name="day/[day]" options={{ headerShown: false, title: 'Day' }} />
      </Stack>
    </SafeAreaProvider>
  )
}
