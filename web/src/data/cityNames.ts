import { AREA_KM } from '../stats/areas'
import { distanceKm } from './parse'

/** Where a position is, such as "near Graz" or "60 km from Graz", and the city that this names. */
export interface Nearby { text: string; city: string }

/**
 * Names a position by the cities around it. Far from every city it says nothing. A text that is `taken` belongs to another
 * place already, so this one gets the next best.
 */
export type NameNear = (lat: number, lon: number, taken?: Set<string>) => Nearby | undefined

/** Beyond the size of an area a city is only named with its distance, and beyond this not at all. */
const FAR_KM = 150
/** A city is no point. Whoever is this close to its middle is still in it. */
const CITY_KM = 5
const KM_PER_DEGREE = 111

interface City { name: string; lat: number; lon: number; thousands: number }
type Around = City & { km: number }

/** Reads the list that scripts/city-names.mjs makes: a credit, then one line for each square degree. */
export function readCityNames(text: string): NameNear {
  const squares = new Map(text.split('\n').filter(line => line && !line.startsWith('#')).map(line => {
    const end = line.indexOf(';')
    return [line.slice(0, end), line.slice(end + 1)]
  }))
  // Read once and kept, because a year of photos asks for the same few squares hundreds of times.
  const read = new Map<string, City[]>()
  const citiesIn = (south: number, west: number): City[] => {
    const square = `${south},${west}`
    const cities = read.get(square) ?? squares.get(square)?.split(';').map(city => {
      const [name, north, east, thousands] = city.split('|') as [string, string, string, string]
      return { name, lat: south + Number(north) / 100, lon: west + Number(east) / 100, thousands: Number(thousands) }
    }) ?? []
    read.set(square, cities)
    return cities
  }

  return (lat, lon, taken) => {
    const tall = Math.ceil(FAR_KM / KM_PER_DEGREE)
    // Degrees grow narrow toward the poles, until all of them are close, and after 179 comes -180.
    const wide = Math.min(180, Math.ceil(FAR_KM / (KM_PER_DEGREE * Math.max(0.005, Math.cos((lat * Math.PI) / 180)))))
    const around: Around[] = []
    for (let south = Math.floor(lat) - tall; south <= Math.floor(lat) + tall; south++) {
      for (let step = -wide; step <= wide; step++) {
        const west = ((((Math.floor(lon) + step + 180) % 360) + 360) % 360) - 180
        for (const city of citiesIn(south, west)) around.push({ ...city, km: distanceKm(lat, lon, city.lat, city.lon) })
      }
    }
    // A large city is known better than a village next to it, but it has to be close for that.
    const pull = (c: Around) => c.thousands / (c.km + CITY_KM) ** 2
    const near = around.filter(c => c.km <= AREA_KM).sort((a, b) => pull(b) - pull(a))
    const far = around.filter(c => c.km > AREA_KM && c.km <= FAR_KM).sort((a, b) => a.km - b.km)
    const distance = (c: Around): Nearby => ({ text: `${Math.max(10, Math.round(c.km / 10) * 10)} km from ${c.name}`, city: c.name })
    const answers = [...near.map((c): Nearby => ({ text: `near ${c.name}`, city: c.name })), ...near.map(distance), ...far.map(distance)]
    return answers.find(answer => !taken?.has(answer.text)) ?? answers[0]
  }
}

/** The list is large, so it only comes when some place has no name, as photos never do. It ships with the app. */
export const loadCityNames = async (): Promise<NameNear> => readCityNames((await import('./cityNames.txt?raw')).default)
