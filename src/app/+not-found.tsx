import { Redirect } from 'expo-router'

/** An address from outside that leads nowhere, such as one from an older version, opens the first tab. */
export default function NotFound() {
  return <Redirect href="/" />
}
