import { useRouter } from 'expo-router'
import { NamePlacesScreen } from '../../screens/NamePlaces'
import { useOpen } from '../../ui/useOpen'

export default function NamePlacesPage() {
  const router = useRouter()
  const open = useOpen()
  return <NamePlacesScreen onBack={() => router.back()} onDay={day => open({ pathname: '/day/[day]', params: { day } })} />
}
