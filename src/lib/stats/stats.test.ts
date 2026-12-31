import { expect, test } from 'vitest'
import { encodePolyline, fakeActivity as fake, fakeAthletes } from '@/lib/fixtures/athletes'
import { formatPlace, garminCredit, langFor, messages } from '@/lib/i18n'
import { cleanActivities, type StravaActivity } from '@/lib/strava/clean'
import type { Member } from './awards'
import { PERSONAS, compare, persona } from './fun'
import { activeDates, buildRecap, garminDevices, longestStreak } from './individual'
import { buildPartyRecap, forSharing, uniqueNames } from './party'
import { NOWHERE, decodePolyline, dropHomeRoutes, findTrips, km, trimRoute, type Point } from './places'
import { placeName } from './placeName'

const NOW = new Date('2026-12-29T12:00:00Z')
const at = (date: string, over: Partial<StravaActivity> = {}) =>
  fake({ id: Math.round(Date.parse(`${date}:00Z`) / 1000), start_date_local: `${date}:00Z`, ...over })
const clean = (raw: StravaActivity[]) => cleanActivities(raw, 2026)
const member = (name: string, raw: StravaActivity[], bib = 1): Member => ({ id: name, name, bib, activities: clean(raw) })
const party = (...members: Member[]) => buildPartyRecap(members, 2026, NOW, () => NOWHERE)
const days = (count: number, from: string, over: Partial<StravaActivity> = {}) =>
  Array.from({ length: count }, (_, i) => at(new Date(Date.parse(`${from}T08:00Z`) + i * 86400_000).toISOString().slice(0, 16), over))
const demo = fakeAthletes(2026).map((a, i) => member(a.name, a.activities, i + 1))

const PORTO: [number, number] = [41.15, -8.62]
const TOKYO: [number, number] = [35.68, 139.76]

test('streaks cross months and clock changes, and count each day once', () => {
  expect(longestStreak(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-28', '2026-03-29'])).toEqual({ days: 3, from: '2026-02-27', to: '2026-03-01' })
  expect(longestStreak([])).toBeNull()
  expect(activeDates(clean([at('2026-05-01T07:00'), at('2026-05-01T19:00')]))).toEqual(['2026-05-01'])
})

test('individual recap adds up and never highlights private activities', () => {
  const recap = buildRecap('Ana', clean([
    at('2026-05-04T07:00', { name: 'Visible', kudos_count: 2 }),
    at('2026-05-05T07:00', { name: 'Hidden', private: true, moving_time: 20_000, elapsed_time: 20_000, kudos_count: 50 }),
  ]), 2026, NOW, placeName)
  expect(recap.totals).toEqual({ count: 2, moving: 23_600, distance: 20_000, climb: 200 })
  expect(recap.longest?.name).toBe('Visible')
  expect(recap.kudos?.name).toBe('Visible')
  expect(JSON.stringify(recap)).not.toContain('Hidden')
  expect(recap.weekdays).toEqual([1, 1, 0, 0, 0, 0, 0])
  expect(recap.days.reduce((a, b) => a + b)).toBe(23_600)
  expect(recap.soFar).toBe(true)
})

test('an empty year still produces a recap', () => {
  const recap = buildRecap('Ana', [], 2026, new Date('2027-01-05'), placeName)
  expect(recap).toMatchObject({ activeDays: 0, streak: null, longest: null, trips: [], soFar: false })
})

test('polylines decode, and trimming hides both ends and any pass by the start', () => {
  expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]])
  const line = Array.from({ length: 21 }, (_, i): Point => [41 + i * 0.001, -8])
  const there = [...line, ...line.toReversed(), ...line]
  for (const p of trimRoute(there)) {
    expect(km(p, there[0]) * 1000).toBeGreaterThanOrEqual(200)
    expect(km(p, there.at(-1)!) * 1000).toBeGreaterThanOrEqual(200)
  }
  expect(trimRoute(line.slice(0, 3))).toEqual([])
})

test('only far-away places become trips', () => {
  const second: [number, number] = [38.72, -9.14] // Lisbon, 270 km away, but visited again a month later
  const route = encodePolyline(Array.from({ length: 20 }, (_, i): [number, number] => [TOKYO[0] + i * 0.002, TOKYO[1]]))
  const trips = findTrips(clean([
    ...days(20, '2026-01-01', { start_latlng: PORTO }),
    ...days(1, '2026-03-01', { start_latlng: second }),
    ...days(1, '2026-04-01', { start_latlng: second }),
    ...days(3, '2026-06-01', { start_latlng: TOKYO, map: { summary_polyline: route } }),
    ...days(1, '2026-07-01', { start_latlng: [41.55, -8.42] }), // 50 km from home
  ]), placeName)
  expect(trips).toHaveLength(1)
  expect(trips[0]).toMatchObject({ place: { town: { en: 'Tokyo', pt: 'Tóquio' }, country: 'JP' }, count: 3, from: '2026-06-01', to: '2026-06-03' })
  expect(trips[0].route.length).toBeGreaterThan(5)
})

test('home is never a trip, even with more activities on holiday', () => {
  const madeira = days(6, '2026-08-01', { start_latlng: [32.65, -16.91] })
  const home = ['2026-01-10', '2026-03-05', '2026-10-02'].flatMap((d) => days(1, d, { start_latlng: PORTO }))
  expect(findTrips(clean([...home, ...madeira]), placeName).map((t) => t.place.town?.en)).toEqual(['Funchal'])
  // One run at home: no way to tell which is which, so show nothing.
  expect(findTrips(clean([...home.slice(0, 1), ...madeira]), placeName)).toEqual([])
})

test('no recap contains a usual place', () => {
  const homes = [PORTO, [38.72, -9.14], [40.21, -8.43], [41.55, -8.42]] as Point[]
  const recap = buildPartyRecap(demo, 2026, NOW, placeName)
  expect(recap.trips.length).toBeGreaterThan(3)
  for (const t of recap.trips) for (const p of [t.at, ...t.route]) for (const h of homes) expect(km(p, h)).toBeGreaterThan(90)
})

test('team totals cover every sport, and distance is split in the sports people have in common', () => {
  const recap = party(
    member('A', [at('2026-01-01T08:00', { sport_type: 'VirtualRide' }), at('2026-01-02T08:00', { sport_type: 'Swim', distance: 2000 }), at('2026-01-03T08:00')]),
    member('B', [at('2026-01-01T08:00', { sport_type: 'VirtualRide', moving_time: 7200 }), at('2026-01-05T08:00', { distance: 30_000 })]),
    member('C', [at('2026-01-06T08:00', { sport_type: 'Yoga', distance: 0 })]),
  )
  expect(recap.totals).toMatchObject({ count: 6, moving: 7 * 3600, distance: 42_000 })
  expect(recap.sports.map((s) => [s.sport, s.moving / 3600])).toEqual([['indoorRide', 3], ['run', 2], ['swim', 1], ['gym', 1]])
  expect(recap.contributions[0]).toMatchObject({ unit: 'time', parts: [{ member: 'A', value: 10_800 }, { member: 'B', value: 10_800 }, { member: 'C', value: 3600 }] })
  // Indoor cycling has no distance, and only one person swims.
  expect(recap.shared).toEqual([{ sport: 'run', unit: 'distance', total: 40_000, parts: [{ member: 'A', value: 10_000, share: 0.25 }, { member: 'B', value: 30_000, share: 0.75 }] }])
})

test('outings together need the same time and place', () => {
  const here = { start_latlng: PORTO }
  const recap = party(
    member('A', days(4, '2026-01-01', here)),
    member('B', [...days(2, '2026-01-01', { start_latlng: [41.152, -8.62] }), ...days(2, '2026-01-03', { start_latlng: [41.2, -8.62] })]),
    member('C', days(4, '2026-01-01', { ...here, private: true })),
  )
  expect(recap.duo).toEqual({ members: ['A', 'B'], count: 2 })
  expect(recap.joint).toEqual({ activities: 2, races: 0, everyone: 0, allRaces: 0 })
  // Passing each other for ten minutes isn't training together.
  expect(party(member('A', [at('2026-01-01T08:00', here)]), member('B', [at('2026-01-01T08:50', here)])).joint.activities).toBe(0)
})

test('an outing counts once, however many people and recordings it has', () => {
  const here = { start_latlng: PORTO }
  const recap = party(
    member('A', [at('2026-01-01T08:00', { ...here, elapsed_time: 1200 }), at('2026-01-01T08:25', { ...here, elapsed_time: 1200 })]), // stopped halfway
    member('B', [at('2026-01-01T08:00', here), at('2026-01-02T08:00', here)]),
    member('C', [at('2026-01-01T08:05', here), at('2026-01-02T08:00', here)]),
  )
  expect(recap.joint).toMatchObject({ activities: 2, everyone: 1 })
  expect(recap.duo).toEqual({ members: ['B', 'C'], count: 2 })
})

test('races count once for the team, and allow for big start areas', () => {
  const race = (date: string, start_latlng: [number, number] | null) => at(date, { workout_type: 1, start_latlng })
  const recap = party(
    member('A', [race('2026-03-01T09:00', PORTO), race('2026-04-01T09:00', PORTO), race('2026-05-01T09:00', null)]),
    member('B', [race('2026-03-01T09:40', [41.16, -8.62]), race('2026-04-01T09:00', [41.3, -8.62])]), // a later wave, and another town
  )
  expect(recap.joint).toEqual({ activities: 1, races: 1, everyone: 1, allRaces: 4 })
})

test('contribution shares add up to 100%', () => {
  const recap = party(...demo)
  expect(recap.contributions).toHaveLength(5)
  for (const c of recap.contributions) expect(c.parts.reduce((s, p) => s + p.share, 0)).toBeCloseTo(1)
})

test('everyone gets a kind award, even with an empty year', () => {
  const recap = party(...demo, member('Zero', []))
  for (const m of recap.members) expect(recap.awards.some((a) => a.member === m.id && a.tone === 'kind')).toBe(true)
  expect(recap.awards).toContainEqual(expect.objectContaining({ member: 'Zero', id: 'sofaSpecialist', value: 0, tone: 'tease' }))
})

test('private activities never decide awards about when someone trains', () => {
  const recap = party(member('A', days(9, '2026-01-01', { private: true, start_date_local: '2026-01-01T05:00:00Z' })), member('B', days(2, '2026-01-01')))
  expect(recap.awards.map((a) => a.id)).not.toContain('earlyBird')
})

test('shared videos have no teasing', () => {
  const recap = party(...demo, member('Zero', []))
  expect(recap.awards.some((a) => a.tone === 'tease')).toBe(true)
  expect(forSharing(recap).awards.every((a) => a.tone === 'kind')).toBe(true)
})

test('places get the name people would use', () => {
  const names = (at: Point) => (['en', 'pt'] as const).map((lang) => formatPlace(placeName(at), lang))
  expect(names([35.67, 139.77])).toEqual(['Tokyo, Japan', 'Tóquio, Japão'])
  expect(names([38.71, -9.14])).toEqual(['Lisbon, Portugal', 'Lisboa, Portugal'])
  expect(names([45.92, 6.87])[1]).toMatch(/^Chamonix.*, França$/)
  expect(names([-48, -125])).toEqual(['Off the grid', 'Fora do mapa'])
})

test('Portuguese in Portugal, English everywhere else', () => {
  expect(['PT', 'BR', 'GB', null].map(langFor)).toEqual(['pt', 'en', 'en', 'en'])
})

test('every award reads properly in both languages', () => {
  const { awards } = party(...demo, member('Zero', []))
  for (const award of awards) {
    const [en, pt] = [messages.en, messages.pt].map((m) => [m.awards[award.id][0], m.awards[award.id][1](award)])
    for (const text of [...en, ...pt]) expect(text).not.toMatch(/undefined|NaN|^$/)
    expect(pt[1]).not.toBe(en[1])
  }
  const day = { value: 1 }
  expect(messages.en.awards.sofaSpecialist[1](day)).toBe('Only 1 active day all year')
  expect(messages.pt.awards.sofaSpecialist[1](day)).toBe('Só 1 dia ativo no ano inteiro')
  expect(messages.pt.awards.longHauler[1]({ value: 9000 })).toBe('2,5 horas de uma só vez')
})

test('Garmin gets credit whenever its devices recorded something', () => {
  const credit = (...devices: (string | null)[]) =>
    garminCredit(garminDevices(clean(devices.map((device_name, i) => at(`2026-05-0${i + 1}T08:00`, { device_name })))), 'en')
  expect(credit('Apple Watch', null)).toBeNull()
  expect(credit('Garmin Edge 540', 'Garmin Forerunner 265', 'Garmin Forerunner 265')).toBe('Garmin Forerunner 265, Garmin Edge 540')
  expect(credit('Garmin Edge 540', 'Zwift')).toBe('Includes data from Garmin Edge 540')
  expect(credit('Garmin A', 'Garmin B', 'Garmin C', 'Garmin D')).toBe('Includes data from Garmin devices')
})

test('only routes far from home are stored', () => {
  const route = { map: { summary_polyline: encodePolyline([[1, 1], [2, 2]]) } }
  const home = days(20, '2026-01-01', { start_latlng: PORTO, ...route })
  const trip = at('2026-06-01T08:00', { start_latlng: TOKYO, ...route })
  expect(dropHomeRoutes(clean([...home, trip])).filter((a) => a.polyline).map((a) => a.at)).toEqual([TOKYO])
  expect(dropHomeRoutes(clean([trip])).filter((a) => a.polyline)).toEqual([]) // can't tell home from away
})

test('races count however Strava marks them, but never private ones', () => {
  const recap = buildRecap('Ana', clean([
    at('2026-03-01T09:00', { name: 'Run race', workout_type: 1 }), at('2026-03-02T09:00', { name: 'Ride race', sport_type: 'Ride', workout_type: 11 }),
    at('2026-03-03T09:00', { name: 'Tagged', tags: ['Competition'] }), at('2026-03-06T09:00', { name: 'New tag', sport_type: 'Swim', tags: ['Race'] }), at('2026-03-04T09:00', { name: 'Long run', workout_type: 2 }),
    at('2026-03-05T09:00', { name: 'Hidden', workout_type: 1, private: true, pr_count: 9, elev_high: 3000 }),
  ]), 2026, NOW, placeName)
  expect(recap.races.map((r) => r.name)).toEqual(['Run race', 'Ride race', 'Tagged', 'New tag'])
  expect([recap.prs, recap.extremes.high]).toEqual([0, null])
})

test('extremes skip hidden times and count the small hours as the night before', () => {
  const { extremes } = buildRecap('Ana', clean([
    at('2026-03-01T05:12'), at('2026-03-02T22:40'), at('2026-03-03T01:15', { name: 'Late' }), at('2026-03-10T08:00', { elev_high: 1993 }),
    { ...at('2026-03-11T00:00'), start_date_local: '2026-03-11T00:00:01Z' },
  ]), 2026, NOW, placeName)
  expect(extremes.early?.time).toBe('05:12')
  expect(extremes.late).toMatchObject({ time: '01:15', name: 'Late' })
  expect(extremes.high?.metres).toBe(1993)
  expect(extremes.rest).toEqual({ days: 6, from: '2026-03-04', to: '2026-03-09' })
})

test('comparisons are true', () => {
  const year = (over: Partial<StravaActivity>) => compare(clean(days(10, '2026-01-01', over)))
  expect(year({ distance: 28_000, total_elevation_gain: 884.9, moving_time: 5400, elapsed_time: 5400 })).toEqual({ everests: 1, reach: { en: 'Porto', pt: 'Porto' }, matches: 10 })
  expect(year({ distance: 100, total_elevation_gain: 0, moving_time: 60 })).toEqual({ everests: null, reach: null, matches: null })
  expect(year({ distance: 240_000 }).reach?.pt).toBe('Berlim')
})

test('every type of athlete can come up', () => {
  const hour = (h: string, over: Partial<StravaActivity> = {}) => days(12, '2026-01-01').map((a) => ({ ...a, distance: 5500, total_elevation_gain: 0, start_date: a.start_date.replace('08:00', h), start_date_local: a.start_date_local.replace('08:00', h), ...over }))
  const trips = ([[35.7, 139.8], [40.7, -74], [-33.9, 18.4], [64.1, -21.9], [45.9, 6.9]] as const).map((p, i) => at(`2026-0${i + 4}-01T12:00`, { start_latlng: [...p], distance: 5500, total_elevation_gain: 0 }))
  const sports = ['Ride', 'Swim', 'Walk', 'Yoga', 'Padel', 'Rowing', 'AlpineSki']
  const cases: Record<string, StravaActivity[]> = {
    goat: hour('12:00', { distance: 10_500, total_elevation_gain: 600 }),
    diesel: hour('12:00', { moving_time: 15_000, elapsed_time: 15_000 }),
    clock: days(360, '2026-01-01', { distance: 5500, total_elevation_gain: 0 }).map((a) => ({ ...a, start_date_local: a.start_date_local.replace('08:00', '12:00') })),
    alarm: hour('05:30'), owl: hour('22:30'),
    swissKnife: sports.flatMap((sport_type, i) => days(3, `2026-0${i + 1}-01`, { sport_type, distance: 0, total_elevation_gain: 0 })),
    bibs: hour('12:00', { workout_type: 1 }), records: hour('12:00', { pr_count: 40 }),
    passport: [...days(20, '2026-01-01', { start_latlng: PORTO, distance: 5500, total_elevation_gain: 0 }), ...trips],
    round: hour('12:00', { distance: 10_010 }),
  }
  expect(Object.keys(cases).sort()).toEqual([...PERSONAS].sort())
  for (const [id, list] of Object.entries(cases)) expect(persona(clean(list))?.id).toBe(id)
  expect(persona(clean(days(4, '2026-01-01')))).toBeNull()
})

test('namesakes get letters of their surname until they differ', () => {
  const names = (...people: string[]) => uniqueNames(people.map((p, i) => ({ name: p.split('|')[0], surname: p.split('|')[1], bib: i + 1 })))
  expect(names('Rui|Costa', 'Ana|Costa')).toEqual(['Rui', 'Ana'])
  expect(names('Rui|Silva', 'Rui|Santos', 'Rui|Amaro', 'Ana|Sá')).toEqual(['Rui Si', 'Rui Sa', 'Rui A', 'Ana'])
  expect(names('João|Silva', 'Joao|silvano')).toEqual(['João Silva', 'Joao silvan'])
  expect(names('Rui|Amaro', 'Rui|Amaro Jorge', 'Rui|')).toEqual(['Rui Amaro', 'Rui Amaro J', 'Rui'])
  expect(names('Rui|Sá', 'Rui|Sa', 'Eva|', 'Eva|')).toEqual(['Rui Sá 1', 'Rui Sa 2', 'Eva 3', 'Eva 4'])
})

test('best times keep the fastest, and the team keeps whoever ran it', () => {
  const runner = (name: string, ...seconds: number[]) => ({
    ...member(name, days(seconds.length, '2026-01-01')),
    activities: clean(days(seconds.length, '2026-01-01', { name })).map((a, i) => ({ ...a, bests: [{ distance: '10k' as const, seconds: seconds[i], approx: false, pr: false }] })),
  })
  const members = [runner('Ana', 3000, 2800), runner('Rui', 2700), runner('Zé', 2800), runner('Eva', 3100), runner('Tó', 3200)]
  expect(buildRecap('Ana', members[0].activities, 2026, NOW, placeName).bests).toMatchObject([{ distance: '10k', seconds: 2800, date: '2026-01-02' }])
  expect(party(...members).records).toEqual([{ distance: '10k', seconds: 2700, approx: false, pr: false, members: ['Rui'] }])
  expect(party(members[0], members[2]).records[0].members).toEqual(['Ana', 'Zé'])
  expect(party(member('Eva', days(1, '2026-01-01'))).records).toEqual([])
})
