import { Stack, type ErrorBoundaryProps } from 'expo-router'
import { useEffect, type ReactNode } from 'react'
import { Platform, PlatformColor } from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { forgetPart } from '../../remembered'
import { HAS_GLASS } from '../../ui/Glass'
import { Page } from '../../ui/Page'
import { Button, Card } from '../../ui/parts'
import { Text } from '../../ui/Text'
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

/** When a screen of a tab can't be drawn, only that tab says so. The others still work, and no data is touched. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    console.error('A screen could not be drawn', error)
    forgetPart()
  }, [error])
  return (
    <SafeAreaProvider>
      <BelowStatusBar>
        <Card title="This screen could not be shown">
          <Text>Your data is still on this phone. If trying again doesn’t help, close Traces completely and open it again.</Text>
          <Button main wide title="Try again" onPress={() => { void retry() }} />
        </Card>
      </BelowStatusBar>
    </SafeAreaProvider>
  )
}
/** There is no title that would keep the page away from the clock. An iPhone does that by itself. */
function BelowStatusBar({ children }: { children: ReactNode }) {
  const { top } = useSafeAreaInsets()
  return <Page style={Platform.OS === 'android' && { paddingTop: top }}>{children}</Page>
}

/**
 * An iPhone colors a title by itself, for light and dark. Without this, the router would tell it anew when the phone turns dark, and the bar of
 * a tab that is out of sight then loses its glass and the blur that keeps the title readable.
 */
const BY_ITSELF = {
  // The router takes it as it is. Only its type knows nothing but words.
  headerTintColor: Platform.OS === 'ios' ? (PlatformColor('label') as unknown as string) : undefined,
  unstable_nativeProps: { headerConfig: { experimental_userInterfaceStyle: 'unspecified' as const } },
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
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          ...(Platform.OS === 'ios'
            // Since iOS 26, a page runs on below its title, and the system keeps the title readable.
            ? { ...BY_ITSELF, headerTransparent: true, headerLargeTitleShadowVisible: false, ...(HAS_GLASS ? {} : { headerBlurEffect: 'systemChromeMaterial' as const }) }
            : { headerTintColor: theme.ink as string, headerStyle: { backgroundColor: theme.page as string } }),
        }}
      >
        {PAGES[segment].map(({ name, options }) => <Stack.Screen key={name} name={name} options={options} />)}
      </Stack>
    </SafeAreaProvider>
  )
}
