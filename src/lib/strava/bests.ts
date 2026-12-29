import type { Activity } from './clean'

export const DISTANCES = { '10k': 10_000, half: 21_097.5, marathon: 42_195, '50k': 50_000 } as const
export type Distance = keyof typeof DISTANCES
/** `approx`: added up from whole kilometres, because Strava had no time for this distance. */
export type Best = { distance: Distance; seconds: number; approx: boolean; pr: boolean }

/** The fields we use from one activity's own page (GET /activities/{id}). */
export type StravaDetail = {
  best_efforts?: { distance: number; elapsed_time: number; pr_rank?: number | null }[] | null
  splits_metric?: { distance: number; elapsed_time: number }[] | null
}

const each = Object.entries(DISTANCES) as [Distance, number][]
/** GPS often measures a race a little short. */
const TOLERANCE = 0.01
const longEnough = (metres: number, target: number) => metres >= target * (1 - TOLERANCE)

/**
 * Runs worth asking Strava about: each costs a request, and ten people share 200 per 15 minutes.
 * shortcut: goes by average pace, so a fast 10 km inside a long slow run can be missed; raise MAX_DETAILS if Strava raises the limit.
 */
export const MAX_DETAILS = 12
export function candidates(activities: Activity[]): Activity[] {
  const speed = (a: Activity) => a.distance / Math.max(1, a.moving)
  const runs = activities.filter((a) => a.sport === 'run' && !a.private && !a.manual)
    .sort((a, b) => Number(b.race) - Number(a.race) || speed(b) - speed(a))
  const lists = each.map(([, metres]) => runs.filter((a) => longEnough(a.distance, metres)))
  // One from each distance in turn, so no distance uses up all the requests.
  const inTurn = runs.flatMap((_, i) => lists.flatMap((list) => list[i] ?? []))
  return [...new Set(inTurn)].slice(0, MAX_DETAILS)
}

/** Fastest stretch of `target` metres starting at a whole kilometre. */
function fastest(splits: NonNullable<StravaDetail['splits_metric']>, target: number) {
  const total = splits.reduce((sum, s) => sum + s.distance, 0)
  if (!longEnough(total, target)) return null
  if (total <= target) return splits.reduce((sum, s) => sum + s.elapsed_time, 0)
  let best = Infinity
  for (let from = 0; from < splits.length; from++) {
    let left = target, seconds = 0
    for (let i = from; i < splits.length && left > 0; i++) {
      const share = Math.min(1, left / splits[i].distance)
      seconds += splits[i].elapsed_time * share
      left -= splits[i].distance * share
    }
    if (left < 1) best = Math.min(best, seconds)
  }
  return Number.isFinite(best) ? best : null
}

export function readBests({ best_efforts, splits_metric }: StravaDetail): Best[] {
  return each.flatMap(([distance, metres]): Best[] => {
    const effort = best_efforts?.find((e) => Math.abs(e.distance - metres) <= metres * TOLERANCE)
    if (effort) return [{ distance, seconds: effort.elapsed_time, approx: false, pr: effort.pr_rank === 1 }]
    const seconds = fastest(splits_metric?.filter((s) => s.distance > 0) ?? [], metres)
    return seconds ? [{ distance, seconds: Math.round(seconds), approx: true, pr: false }] : []
  })
}

/** Adds best times to the runs that may hold them. A failed request only costs those times, never the recap. */
export async function withBests(activities: Activity[], detail: (id: number) => Promise<StravaDetail>): Promise<Activity[]> {
  const found = new Map<number, Best[]>()
  const wanted = candidates(activities)
  for (let from = 0; from < wanted.length; from += 4) {
    const batch = wanted.slice(from, from + 4)
    const results = await Promise.allSettled(batch.map((a) => detail(a.id)))
    results.forEach((r, i) => { if (r.status === 'fulfilled') found.set(batch[i].id, readBests(r.value)) })
    const failed = results.find((r) => r.status === 'rejected')
    if (failed) {
      console.error('Some best times are missing', failed.reason)
      break // most likely the request limit, so don't add to it
    }
  }
  return activities.map((a) => (found.has(a.id) ? { ...a, bests: found.get(a.id)! } : a))
}
