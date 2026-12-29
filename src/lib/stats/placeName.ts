import towns from '../../../data/cities.json'
import { NOWHERE, km, type PlaceName } from './places'

const pull = (t: { people: number; away: number }) => t.people / (t.away + 2) ** 2

/**
 * The most prominent town within 15 km (big and close beats small or far), or else the nearest one. Looked up here so coordinates never go to another service.
 * Server only: the list is about 2 MB.
 */
export const placeName: PlaceName = (at) => {
  const near = (towns as unknown as [name: string, country: string, lat: number, lng: number, people: number, portuguese?: string][])
    .filter((t) => Math.abs(t[2] - at[0]) < 3)
    .map(([en, country, lat, lng, people, pt = en]) => ({ town: { en, pt }, country, people, away: km(at, [lat, lng]) }))
    .filter((t) => t.away < 300)
    .sort((a, b) => a.away - b.away)
  if (!near.length) return NOWHERE
  const local = near.filter((t) => t.away <= 15).sort((a, b) => pull(b) - pull(a))[0] ?? near[0]
  return { town: local.away > 75 ? null : local.town, country: local.country }
}
