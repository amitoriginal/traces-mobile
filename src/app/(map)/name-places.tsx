import { useRouter } from 'expo-router'
import { NamePlacesScreen } from '../../screens/NamePlaces'

export default function NamePlacesPage() {
  const router = useRouter()
  return <NamePlacesScreen onBack={() => router.back()} onDay={day => router.push({ pathname: '/day/[day]', params: { day } })} />
}
