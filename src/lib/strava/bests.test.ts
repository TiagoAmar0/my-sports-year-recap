import { expect, test, vi } from 'vitest'
import { fakeActivity as fake } from '@/lib/fixtures/athletes'
import { MAX_DETAILS, candidates, readBests, withBests } from './bests'
import { cleanActivities, type StravaActivity } from './clean'

const runs = (...list: Partial<StravaActivity>[]) =>
  cleanActivities(list.map((r, i) => fake({ id: i + 1, start_date_local: new Date(Date.UTC(2026, 0, i + 1, 8)).toISOString(), ...r })), 2026)
const splits = (...seconds: number[]) => seconds.map((elapsed_time) => ({ distance: 1000, elapsed_time }))

test('Strava’s own times are matched by distance and keep the personal record', () => {
  expect(readBests({ best_efforts: [
    { distance: 5000, elapsed_time: 1300 }, { distance: 10_000, elapsed_time: 2700, pr_rank: 2 }, { distance: 20_000, elapsed_time: 5700, pr_rank: 1 }, { distance: 21_097, elapsed_time: 6000, pr_rank: 1 },
  ] })).toEqual([{ distance: '10k', seconds: 2700, approx: false, pr: false }, { distance: 'half', seconds: 6000, approx: false, pr: true }])
})

test('without them the fastest stretch of kilometres counts, with part of the last one', () => {
  const [ten] = readBests({ best_efforts: [], splits_metric: splits(400, ...Array(10).fill(300), 400) })
  expect(ten).toEqual({ distance: '10k', seconds: 3000, approx: true, pr: false })
  const half = readBests({ splits_metric: splits(...Array(22).fill(300)) }).find((b) => b.distance === 'half')
  expect(half?.seconds).toBe(Math.round(21.0975 * 300))
  expect(readBests({ splits_metric: [...splits(...Array(9).fill(300)), { distance: 920, elapsed_time: 280 }] })).toHaveLength(1) // 9.92 km by GPS
  expect(readBests({ splits_metric: splits(...Array(9).fill(300)) })).toEqual([])
  expect(readBests({})).toEqual([])
})

test('looks up races first, then the fastest, and never private, typed-in or other sports', () => {
  const list = runs(
    { distance: 12_000 }, { distance: 11_000, moving_time: 5000, workout_type: 1 }, { distance: 9000 }, { distance: 15_000, private: true },
    { distance: 15_000, manual: true }, { distance: 40_000, sport_type: 'Ride' }, { distance: 11_000 },
  )
  expect(candidates(list).map((a) => a.id)).toEqual([2, 1, 7])
})

test('stays within the request limit without forgetting the long distances', () => {
  const list = runs(...Array.from({ length: 30 }, () => ({ distance: 14_000, moving_time: 3600 })), { distance: 51_000, moving_time: 20_000, elapsed_time: 20_000 })
  expect(candidates(list)).toHaveLength(MAX_DETAILS)
  expect(candidates(list).map((a) => a.id)).toContain(31)
})

test('a failed request stops the rest and keeps what it has', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  let calls = 0
  const list = await withBests(runs(...Array.from({ length: 10 }, () => ({ distance: 10_500 }))), async () => {
    if (++calls === 3) throw new Error('429')
    return { best_efforts: [{ distance: 10_000, elapsed_time: 2800 }] }
  })
  expect(calls).toBe(4)
  expect(list.filter((a) => a.bests?.length)).toHaveLength(3)
  expect(list).toHaveLength(10)
})
