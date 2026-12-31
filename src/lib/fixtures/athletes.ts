import type { StravaDetail } from '@/lib/strava/bests'
import type { StravaActivity } from '@/lib/strava/clean'

/** Made-up athletes for tests and the demo. Real Strava data must never be used here. */
type Profile = { name: string; home: [number, number]; mix: Record<string, number>; perWeek: number; hour: number; trips: [number, number, number][]; races?: [day: number, name: string, sport: string, km: number, minutes: number][] }

const PROFILES: Profile[] = [
  { name: 'Marta', home: [41.15, -8.62], mix: { Run: 6, TrailRun: 2, WeightTraining: 2 }, perWeek: 5, hour: 6, trips: [[45.92, 6.87, 190], [35.68, 139.76, 290], [28.29, -16.63, 45], [64.15, -21.94, 240]],
    races: [[73, 'Corrida das Pontes', 'Run', 10.08, 47.6], [101, 'Meia da Ribeira', 'Run', 21.2, 104.3], [150, 'Ultra da Serra', 'TrailRun', 52.4, 431], [305, 'Maratona do Mar', 'Run', 42.5, 225.2]] },
  { name: 'João', home: [41.16, -8.6], mix: { Ride: 7, VirtualRide: 4, Run: 1 }, perWeek: 4.5, hour: 18, trips: [[39.57, 2.65, 110]], races: [[73, 'Corrida das Pontes', 'Run', 10.05, 52.1], [220, 'Granfondo do Vale', 'Ride', 118, 262]] },
  { name: 'Inês', home: [41.15, -8.62], mix: { Swim: 5, Yoga: 3, Walk: 3, Run: 1 }, perWeek: 4, hour: 12, trips: [[28.29, -16.63, 45]], races: [[101, 'Meia da Ribeira', 'Run', 21.15, 118.9]] },
  { name: 'Rui', home: [38.72, -9.14], mix: { Padel: 5, Run: 2, WeightTraining: 2 }, perWeek: 2, hour: 21, trips: [] },
  { name: 'Sofia', home: [40.21, -8.43], mix: { EBikeRide: 3, Hike: 4, Ride: 2 }, perWeek: 2.5, hour: 9, trips: [[64.15, -21.94, 200]] },
  { name: 'Tomás', home: [41.55, -8.42], mix: { Run: 1, Walk: 1 }, perWeek: 0.5, hour: 17, trips: [] },
]

const PACE: Record<string, [speed: number, climbPerKm: number, minutes: number]> = {
  Run: [2.9, 8, 45], TrailRun: [2.3, 35, 80], Ride: [7.2, 12, 110], VirtualRide: [8.5, 10, 60], EBikeRide: [6.5, 18, 90],
  Swim: [0.8, 0, 45], Walk: [1.4, 5, 60], Hike: [1.1, 50, 180], WeightTraining: [0, 0, 50], Yoga: [0, 0, 40], Padel: [0, 0, 90],
}

/** Small repeatable random generator (mulberry32), so the demo looks the same every time. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function encodePolyline(points: [number, number][]) {
  let out = '', lat = 0, lng = 0
  const put = (v: number) => {
    v = v < 0 ? ~(v << 1) : v << 1
    for (; v >= 32; v >>= 5) out += String.fromCharCode((32 | (v & 31)) + 63)
    out += String.fromCharCode(v + 63)
  }
  for (const p of points) {
    const [a, b] = [Math.round(p[0] * 1e5), Math.round(p[1] * 1e5)]
    put(a - lat)
    put(b - lng)
    ;[lat, lng] = [a, b]
  }
  return out
}

export function fakeActivity(over: Partial<StravaActivity> & { start_date_local: string }): StravaActivity {
  return {
    id: 1, name: 'Morning Run', sport_type: 'Run', start_date: over.start_date_local, elapsed_time: 3600, moving_time: 3600,
    distance: 10_000, total_elevation_gain: 100, kudos_count: 0, manual: false, private: false, trainer: false,
    start_latlng: null, map: null, ...over,
  }
}

/** Like Strava, with ready-made best times for road runs and only kilometre splits for trail runs. */
export function fakeDetail(a: StravaActivity): StravaDetail {
  const pace = a.elapsed_time / a.distance
  if (a.sport_type === 'Run') {
    const best_efforts = [5000, 10_000, 20_000, 21_097, 42_195].filter((d) => d <= a.distance)
      .map((distance) => ({ distance, elapsed_time: Math.round(distance * pace * 0.99), pr_rank: a.workout_type === 1 && distance > 20_000 ? 1 : null }))
    return { best_efforts, splits_metric: [] }
  }
  const splits_metric = Array.from({ length: Math.ceil(a.distance / 1000) }, (_, i) => {
    const distance = Math.min(1000, a.distance - i * 1000)
    return { distance, elapsed_time: Math.round(distance * pace * (1 + 0.1 * Math.sin(i))) }
  })
  return { best_efforts: [], splits_metric }
}

export function fakeAthletes(year: number): { name: string; activities: StravaActivity[] }[] {
  const athletes = PROFILES.map((p, index) => {
    const rnd = random(index + 7)
    const pool = Object.entries(p.mix).flatMap(([sport, weight]) => Array<string>(weight).fill(sport))
    const activities: StravaActivity[] = []
    for (let day = 0; day < 365; day++) {
      const trip = p.trips.find(([, , start]) => day >= start && day < start + 6)
      if (rnd() > (trip ? 0.8 : p.perWeek / 7)) continue
      let sport = pool[Math.floor(rnd() * pool.length)]
      if (trip && !PACE[sport][1]) sport = 'Run'
      const [speed, climb, minutes] = PACE[sport]
      const moving = Math.round(minutes * 60 * (0.6 + rnd() * (rnd() > 0.93 ? 2.6 : 0.9)))
      const date = new Date(Date.UTC(year, 0, 1 + day, Math.min(23, Math.max(5, Math.round(p.hour + (rnd() - 0.5) * 4))), Math.floor(rnd() * 60)))
      const [lat, lng] = trip ?? p.home
      const at: [number, number] = [lat + (rnd() - 0.5) * 0.02, lng + (rnd() - 0.5) * 0.02]
      const loop = Array.from({ length: 40 }, (_, i): [number, number] => {
        const angle = (i / 39) * 2 * Math.PI
        const r = 0.03 * (1 + 0.35 * Math.sin(3 * angle + day))
        return [at[0] + r * Math.sin(angle), at[1] + r * (1 - Math.cos(angle))]
      })
      activities.push(fakeActivity({
        id: index * 1000 + day, name: `${trip ? 'Holiday' : 'Local'} ${sport}`, sport_type: sport,
        start_date: date.toISOString(), start_date_local: date.toISOString(), moving_time: moving, elapsed_time: Math.round(moving * 1.1),
        distance: speed * moving, total_elevation_gain: (speed * moving * climb) / 1000, kudos_count: Math.floor(rnd() * 30),
        pr_count: moving % 3 ? 0 : 1, elev_high: Math.round(((trip ? 900 : 80) + (speed * moving * climb) / 1000)),
        manual: rnd() < 0.03, private: rnd() < 0.04, start_latlng: speed ? at : [], map: speed ? { summary_polyline: encodePolyline(loop) } : null,
      }))
    }
    for (const [day, name, sport_type, km, minutes] of p.races ?? []) {
      const start = new Date(Date.UTC(year, 0, 1 + day, 9, 30)).toISOString()
      const same = activities.findIndex((a) => a.start_date.slice(0, 10) === start.slice(0, 10))
      const race = fakeActivity({
        id: index * 1000 + 500 + day, name, sport_type, start_date: start, start_date_local: start, moving_time: minutes * 60, elapsed_time: minutes * 60,
        distance: km * 1000, total_elevation_gain: km * PACE[sport_type][1], kudos_count: 40 + index, workout_type: sport_type === 'Ride' ? 11 : 1, pr_count: 4, start_latlng: [41.15, -8.62],
      })
      activities.splice(same < 0 ? activities.length : same, same < 0 ? 0 : 1, race)
    }
    return { name: p.name, activities }
  })
  // Inês joins some of Marta's runs, so there is a best duo.
  const together = athletes[0].activities.filter((a) => a.map).filter((_, i) => i % 9 === 0)
  athletes[2].activities.push(...together.map((a) => ({ ...a, id: a.id + 90_000 })))
  return athletes
}
