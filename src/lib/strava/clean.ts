import type { Best } from './bests'

/** The fields we use from Strava's activity list (GET /athlete/activities). */
export type StravaActivity = {
  id: number
  name: string
  sport_type: string
  start_date: string
  /** Local wall-clock time, which Strava labels "Z" even though it isn't UTC. */
  start_date_local: string
  elapsed_time: number
  moving_time: number
  distance: number
  total_elevation_gain: number
  kudos_count: number
  manual: boolean
  private: boolean
  trainer: boolean
  start_latlng: [number, number] | [] | null
  map?: { summary_polyline: string | null } | null
  device_name?: string | null
  /** Undocumented: 1 is a running race and 11 a cycling race. */
  workout_type?: number | null
  tags?: string[] | null
  /** Personal records on segments. */
  pr_count?: number
  elev_high?: number | null
}

const GROUPS = {
  run: ['Run', 'TrailRun'],
  indoorRun: ['VirtualRun'],
  ride: ['Ride', 'MountainBikeRide', 'GravelRide', 'Velomobile', 'Handcycle'],
  indoorRide: ['VirtualRide'],
  eride: ['EBikeRide', 'EMountainBikeRide'],
  swim: ['Swim'],
  walk: ['Walk', 'Hike'],
  snow: ['AlpineSki', 'BackcountrySki', 'NordicSki', 'Snowboard', 'Snowshoe', 'IceSkate'],
  water: ['Rowing', 'VirtualRow', 'Kayaking', 'Canoeing', 'StandUpPaddling', 'Surfing', 'Kitesurf', 'Windsurf', 'Sail'],
  gym: ['WeightTraining', 'Workout', 'Crossfit', 'HighIntensityIntervalTraining', 'Elliptical', 'StairStepper', 'Yoga', 'Pilates'],
  court: ['Soccer', 'Tennis', 'Padel', 'Badminton', 'Squash', 'TableTennis', 'Pickleball', 'Racquetball', 'Basketball', 'Volleyball', 'Golf', 'Cricket'],
} as const

export type Sport = keyof typeof GROUPS | 'other'

/** Sports ranked by distance. Everything else is ranked by time. */
export const BY_DISTANCE: ReadonlySet<Sport> = new Set(['run', 'ride', 'eride', 'swim', 'walk'])

const SPORT_OF = new Map(Object.entries(GROUPS).flatMap(([sport, types]) => types.map((type) => [type as string, sport as Sport])))

export type Activity = {
  id: number
  /** Null for "Only me" activities: counted in totals, never singled out. */
  name: string | null
  private: boolean
  sport: Sport
  /** Local time, e.g. 2026-05-03T07:30:00 */
  start: string
  /** Unix seconds, for comparing people in different time zones. */
  startUtc: number
  elapsed: number
  moving: number
  distance: number
  climb: number
  kudos: number
  manual: boolean
  at: [number, number] | null
  polyline: string | null
  /** Only Garmin devices, because Garmin requires credit wherever its data shows up. */
  garmin: string | null
  race: boolean
  /** Personal records on segments. */
  prs: number
  /** Highest point, in metres. */
  high: number | null
  /** Only on runs we looked up, see bests.ts. */
  bests?: Best[]
}

function normalise(a: StravaActivity): Activity {
  let sport = SPORT_OF.get(a.sport_type) ?? 'other'
  if (sport === 'ride' && a.trainer) sport = 'indoorRide'
  const virtual = sport === 'indoorRide' || a.sport_type.startsWith('Virtual')
  const lifted = sport === 'eride' || a.sport_type === 'AlpineSki' || a.sport_type === 'Snowboard'
  const hidden = virtual || a.private
  return {
    id: a.id,
    name: a.private ? null : a.name,
    private: a.private,
    sport,
    start: a.start_date_local.slice(0, 19),
    startUtc: Date.parse(a.start_date) / 1000,
    elapsed: a.elapsed_time,
    moving: a.moving_time,
    distance: virtual ? 0 : a.distance,
    climb: virtual || lifted ? 0 : a.total_elevation_gain,
    kudos: a.private ? 0 : a.kudos_count,
    manual: a.manual,
    at: !hidden && a.start_latlng?.length === 2 ? a.start_latlng : null,
    polyline: hidden ? null : a.map?.summary_polyline || null,
    garmin: a.device_name?.startsWith('Garmin') ? a.device_name : null,
    race: !a.private && (a.workout_type === 1 || a.workout_type === 11 || !!a.tags?.some((t) => /^(race|competition)$/i.test(t))),
    prs: a.private ? 0 : (a.pr_count ?? 0),
    high: hidden ? null : (a.elev_high ?? null),
  }
}

export const overlapSeconds = (a: Activity, b: Activity) =>
  Math.min(a.startUtc + a.elapsed, b.startUtc + b.elapsed) - Math.max(a.startUtc, b.startUtc)

/** Same workout from two devices, overlapping by 80% of the longer one: keep the one marked as a race, or else the longer. */
function dropDuplicates(activities: Activity[]) {
  const kept: Activity[] = []
  for (const a of activities.toSorted((x, y) => Number(y.race) - Number(x.race) || y.elapsed - x.elapsed)) {
    if (!kept.some((k) => k.elapsed > 0 && overlapSeconds(a, k) >= 0.8 * Math.max(a.elapsed, k.elapsed))) kept.push(a)
  }
  return kept.sort((x, y) => x.startUtc - y.startUtc)
}

/** Applies every "what counts" rule, so the stats code can simply add things up. */
export function cleanActivities(raw: StravaActivity[], year: number): Activity[] {
  const inYear = raw.filter((a) => a.start_date_local.startsWith(`${year}-`)).map(normalise)
  const visible = new Set(inYear.filter((a) => !a.private).map((a) => a.sport))
  // A sport someone only does privately would give itself away in the breakdown.
  return dropDuplicates(inYear).map((a) => (visible.has(a.sport) ? a : { ...a, sport: 'other' }))
}
