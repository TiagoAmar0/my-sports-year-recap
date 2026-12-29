import { expect, test } from 'vitest'
import { fakeActivity as fake } from '@/lib/fixtures/athletes'
import { cleanActivities } from './clean'

const clean = (...raw: Parameters<typeof fake>[0][]) => cleanActivities(raw.map((r, i) => fake({ id: i + 1, ...r })), 2026)

test('uses the local date at New Year', () => {
  const list = clean(
    { start_date_local: '2026-01-01T00:10:00Z', start_date: '2025-12-31T14:10:00Z' },
    { start_date_local: '2026-12-31T23:50:00Z', start_date: '2027-01-01T07:50:00Z' },
    { start_date_local: '2027-01-01T00:05:00Z', start_date: '2026-12-31T23:05:00Z' },
    { start_date_local: '2025-12-31T23:59:00Z' },
  )
  expect(list.map((a) => a.id)).toEqual([1, 2])
})

test('virtual and trainer rides count time only', () => {
  const list = clean(
    { start_date_local: '2026-02-01T08:00:00Z', sport_type: 'VirtualRide', start_latlng: [-11.6, 166.9] },
    { start_date_local: '2026-02-02T08:00:00Z', sport_type: 'Ride', trainer: true },
    { start_date_local: '2026-02-03T08:00:00Z', sport_type: 'Ride' },
  )
  expect(list.map((a) => [a.sport, a.moving, a.distance, a.climb])).toEqual([
    ['indoorRide', 3600, 0, 0], ['indoorRide', 3600, 0, 0], ['ride', 3600, 10_000, 100],
  ])
  expect(list[0].at).toBeNull()
})

test('e-bikes keep distance but not climbing', () => {
  const [a] = clean({ start_date_local: '2026-02-01T08:00:00Z', sport_type: 'EBikeRide' })
  expect([a.sport, a.distance, a.climb]).toEqual(['eride', 10_000, 0])
})

test('private activities count but carry nothing identifying', () => {
  const [a, b] = clean(
    { start_date_local: '2026-02-01T08:00:00Z', private: true, name: 'Secret', kudos_count: 9, start_latlng: [41, -8], map: { summary_polyline: 'abc' } },
    { start_date_local: '2026-02-02T08:00:00Z' },
  )
  expect(a).toMatchObject({ sport: 'run', moving: 3600, distance: 10_000, name: null, at: null, polyline: null, kudos: 0 })
  expect(b.name).toBe('Morning Run')
})

test('a sport done only in private shows as other', () => {
  const [a, b] = clean(
    { start_date_local: '2026-02-01T08:00:00Z', private: true, sport_type: 'Yoga' },
    { start_date_local: '2026-02-02T08:00:00Z' },
  )
  expect([a.sport, b.sport]).toEqual(['other', 'run'])
})

test('the same workout on two devices counts once, keeping the longer', () => {
  const list = clean(
    { start_date_local: '2026-03-01T08:00:00Z', elapsed_time: 3500 },
    { start_date_local: '2026-03-01T08:01:00Z', elapsed_time: 3600 },
    // A short run inside a long outing is a different workout.
    { start_date_local: '2026-03-02T08:00:00Z', elapsed_time: 10_000 },
    { start_date_local: '2026-03-02T09:00:00Z', elapsed_time: 1800 },
  )
  expect(list.map((a) => a.id)).toEqual([2, 3, 4])
})

test('of two recordings of a race, the one marked as a race stays', () => {
  const [a, ...rest] = clean(
    { start_date_local: '2026-03-01T08:00:00Z', elapsed_time: 3600, name: 'Watch' },
    { start_date_local: '2026-03-01T08:01:00Z', elapsed_time: 3500, name: 'City 10k', workout_type: 1 },
  )
  expect([a.name, a.race, rest]).toEqual(['City 10k', true, []])
})
