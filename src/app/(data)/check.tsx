import { Redirect } from 'expo-router'

const Nothing = () => <Redirect href="/data" />

/** Nothing in the app itself, and in builds for tests the page that proves the rules on this phone. */
export default process.env.EXPO_PUBLIC_CHECK ? (require('../../check/CheckPage') as typeof import('../../check/CheckPage')).CheckPage : Nothing
