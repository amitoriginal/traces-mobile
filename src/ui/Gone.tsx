import { useNavigation, useRouter } from 'expo-router'
import { StackActions } from 'expo-router/react-navigation'
import { useEffect } from 'react'

/**
 * Stands in for a page whose trip, year or place is no longer there, as after other files were loaded. It closes itself and what lies on
 * it, also while someone is in another tab. A way to another page would send them there with every tap on this tab.
 */
export function Gone() {
  const navigation = useNavigation()
  const router = useRouter()
  useEffect(() => {
    const state = navigation.getState()
    if (state && state.routes.length > 1) navigation.dispatch({ ...StackActions.popToTop(), target: state.key })
    // It can be the only page, when an address from outside led to it.
    else router.replace('/')
  }, [navigation, router])
  return null
}
