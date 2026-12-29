import type { Activity } from '@/lib/strava/clean'

export type Point = [lat: number, lng: number]
/** Null town: nothing nearby. Null country: open sea. `country` is a two-letter code. */
export type Place = { town: { en: string; pt: string } | null; country: string | null }
export const NOWHERE: Place = { town: null, country: null }
export type Trip = {
  place: Place
  at: Point
  from: string
  to: string
  count: number
  /** Distance from the nearest usual place, in km. */
  away: number
  route: Point[]
}
export type PlaceName = (at: Point) => Place

const rad = Math.PI / 180

export function km([lat1, lng1]: Point, [lat2, lng2]: Point) {
  const h = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Google's encoded polyline format, as Strava sends it. */
export function decodePolyline(encoded: string): Point[] {
  const points: Point[] = []
  let i = 0, lat = 0, lng = 0
  const next = () => {
    let result = 0, shift = 0, byte: number
    do {
      byte = encoded.charCodeAt(i++) - 63
      result |= (byte & 31) << shift
      shift += 5
    } while (byte >= 32)
    return result & 1 ? ~(result >> 1) : result >> 1
  }
  while (i < encoded.length) {
    lat += next()
    lng += next()
    points.push([lat / 1e5, lng / 1e5])
  }
  return points
}

/** Drops everything within `metres` of both the start and the finish, so a route never shows a front door. */
export function trimRoute(points: Point[], metres = 200): Point[] {
  if (points.length < 2) return []
  const near = (p: Point) => km(p, points[0]) * 1000 < metres || km(p, points.at(-1)!) * 1000 < metres
  const first = points.findIndex((p) => !near(p))
  const last = points.findLastIndex((p) => !near(p))
  // A loop can pass home halfway, so points near home go wherever they are.
  const kept = first < 0 ? [] : points.slice(first, last + 1).filter((p) => !near(p))
  return kept.length < 2 ? [] : kept
}

const day = (a: Activity) => a.start.slice(0, 10)

/** Places visited over more than two weeks. These must never be shown: a holiday can have more activities than home. */
function usualPlaces(located: Activity[]): Point[] {
  const clusters: { at: Point; first: number; last: number }[] = []
  for (const { at, startUtc } of located) {
    const cluster = clusters.find((c) => km(c.at, at!) <= 50)
    if (cluster) cluster.last = startUtc
    else clusters.push({ at: at!, first: startUtc, last: startUtc })
  }
  return clusters.filter((c) => c.last - c.first > 14 * 86400).map((c) => c.at)
}

const awayFrom = (usual: Point[], at: Point) => Math.min(...usual.map((u) => km(u, at)))
const AWAY_KM = 100

/** Trips are the only routes ever shown, so we don't store the others. */
export function dropHomeRoutes(activities: Activity[]): Activity[] {
  const usual = usualPlaces(activities.filter((a) => a.at))
  const away = (a: Activity) => a.at && usual.length > 0 && awayFrom(usual, a.at) > AWAY_KM
  return activities.map((a) => (a.polyline && !away(a) ? { ...a, polyline: null } : a))
}

export function findTrips(activities: Activity[], placeName: PlaceName): Trip[] {
  const located = activities.filter((a) => a.at)
  const usual = usualPlaces(located)
  if (!usual.length) return [] // can't tell home from away
  const groups: { at: Point; away: number; items: Activity[] }[] = []
  for (const a of located) {
    const away = awayFrom(usual, a.at!)
    if (away <= AWAY_KM) continue
    const group = groups.find((g) => km(g.at, a.at!) <= 50 && a.startUtc - g.items.at(-1)!.startUtc <= 14 * 86400)
    if (group) group.items.push(a)
    else groups.push({ at: a.at!, away, items: [a] })
  }
  return groups
    .map(({ at, away, items }) => {
      const longest = items.filter((a) => a.polyline).toSorted((a, b) => b.distance - a.distance)[0]
      return {
        place: placeName(at),
        // About 1 km precision: enough for a dot on a world map.
        at: [Math.round(at[0] * 100) / 100, Math.round(at[1] * 100) / 100] as Point,
        from: day(items[0]),
        to: day(items.at(-1)!),
        count: items.length,
        away: Math.round(away),
        route: longest ? trimRoute(decodePolyline(longest.polyline!)) : [],
      }
    })
    .sort((a, b) => b.away - a.away)
    .slice(0, 5)
}
