import { DISTANCES, type Best, type Distance } from '@/lib/strava/bests'
import { BY_DISTANCE, overlapSeconds, type Activity, type Sport } from '@/lib/strava/clean'
import { giveAwards, type Award, type Member } from './awards'
import { activeDates, bestTimes, garminDevices, isSoFar, sportTotals, total, type Garmin, type Totals } from './individual'
import { findTrips, km, type PlaceName, type Trip } from './places'

export type Unit = 'time' | 'distance' | 'climb' | 'days' | 'count'
/** What each person added to a team total, in line-up order: this is a sum, not a ranking. */
export type Contribution = { unit: Unit; total: number; parts: { member: string; value: number; share: number }[] }
export type PartyRecap = {
  year: number
  soFar: boolean
  members: { id: string; name: string; bib: number }[]
  totals: Totals
  sports: ({ sport: Sport } & Totals)[]
  /** Distance in the sports that two or more people do. */
  shared: (Contribution & { sport: Sport })[]
  /** Worked out from start times and places. */
  joint: { activities: number; races: number; everyone: number; /** Different races, together or not. */ allRaces: number }
  /** Fastest in the team at each running distance. */
  records: (Best & { members: string[] })[]
  awards: Award[]
  duo: { members: [string, string]; count: number } | null
  trips: (Trip & { member: string })[]
  contributions: Contribution[]
  garmin: Garmin
}

type Measure = (activities: Activity[]) => number

const measures = {
  time: (list) => total(list).moving,
  distance: (list) => total(list).distance,
  climb: (list) => total(list).climb,
  days: (list) => activeDates(list).length,
  count: (list) => list.length,
} satisfies Record<Unit, Measure>

/** Private and virtual activities have no location, so they never match. Races get more room, because start areas are big and start in waves. */
function sideBySide(a: Activity, b: Activity) {
  if (!a.at || !b.at) return false
  const [seconds, metres] = a.race && b.race ? [1, 2000] : [Math.max(1, Math.min(a.elapsed, b.elapsed) / 2), 500]
  return overlapSeconds(a, b) >= seconds && km(a.at, b.at) * 1000 <= metres
}

/** Everything the team did, with what people did side by side as one outing. */
function findOutings(members: Member[]) {
  type Entry = { member: string; activity: Activity }
  const done: Entry[][] = []
  let open: Entry[][] = []
  const entries = members.flatMap((m) => m.activities.map((activity): Entry => ({ member: m.id, activity })))
  for (const entry of entries.sort((a, b) => a.activity.startUtc - b.activity.startUtc)) {
    const { member, activity } = entry
    const { true: still = [], false: over = [] } = Object.groupBy(open, (g) => String(g.some((e) => e.activity.startUtc + e.activity.elapsed > activity.startUtc)) as 'true' | 'false')
    const { true: same = [], false: apart = [] } = Object.groupBy(still, (g) => String(g.some((e) => e.member !== member && sideBySide(e.activity, activity))) as 'true' | 'false')
    done.push(...over)
    open = [...apart, [...same.flat(), entry]]
  }
  return [...done, ...open].map((g) => ({ members: [...new Set(g.map((e) => e.member))].sort(), race: g.some((e) => e.activity.race) }))
}

function bestDuo(outings: { members: string[] }[]): PartyRecap['duo'] {
  const pairs = outings.flatMap((o) => o.members.flatMap((a, i) => o.members.slice(i + 1).map((b): [string, string] => [a, b])))
  const [best] = Object.values(Object.groupBy(pairs, (p) => p.join())).sort((a, b) => b!.length - a!.length)
  return best ? { members: best[0], count: best.length } : null
}

export function buildPartyRecap(members: Member[], year: number, now: Date, placeName: PlaceName): PartyRecap {
  const everyone = members.flatMap((m) => m.activities)
  const outings = findOutings(members)
  const together = outings.filter((o) => o.members.length > 1)
  const times = members.map((m) => ({ member: m.id, bests: bestTimes(m.activities) }))

  const contribution = (unit: Unit, who = members, pick: (a: Activity) => boolean = () => true): Contribution => {
    const values = who.map((m) => ({ member: m.id, value: measures[unit](m.activities.filter(pick)) }))
    const sum = values.reduce((s, v) => s + v.value, 0)
    return { unit, total: sum, parts: values.map((v) => ({ ...v, share: sum ? v.value / sum : 0 })) }
  }

  const sports = sportTotals(everyone)
  const shared = sports.filter((s) => BY_DISTANCE.has(s.sport)).flatMap(({ sport }) => {
    const pick = (a: Activity) => a.sport === sport
    const who = members.filter((m) => m.activities.some((a) => pick(a) && a.distance > 0))
    return who.length > 1 ? [{ sport, ...contribution('distance', who, pick) }] : []
  })

  return {
    year,
    soFar: isSoFar(year, now),
    members: members.map(({ id, name, bib }) => ({ id, name, bib })),
    totals: total(everyone),
    sports,
    shared,
    joint: {
      activities: together.length,
      races: together.filter((o) => o.race).length,
      everyone: together.filter((o) => o.members.length === members.length).length,
      allRaces: outings.filter((o) => o.race).length,
    },
    records: (Object.keys(DISTANCES) as Distance[]).flatMap((distance) => {
      const all = times.flatMap(({ member, bests }) => bests.filter((b) => b.distance === distance).map((b) => ({ ...b, member })))
      const [best] = all.toSorted((a, b) => a.seconds - b.seconds)
      return best ? [{ distance, seconds: best.seconds, approx: best.approx, pr: best.pr, members: all.filter((b) => b.seconds === best.seconds).map((b) => b.member) }] : []
    }),
    awards: giveAwards(members),
    duo: bestDuo(outings),
    trips: members
      .flatMap((m) => findTrips(m.activities, placeName).map((t) => ({ ...t, route: [], member: m.id }))) // the team sees places, never routes
      .sort((a, b) => b.away - a.away)
      .slice(0, 8),
    contributions: (['time', 'distance', 'climb', 'days', 'count'] as const).map((unit) => contribution(unit)).filter((c) => c.total > 0),
    garmin: garminDevices(everyone),
  }
}

/** First names, plus as many letters of the surname as it takes to tell namesakes apart, or the bib number if the whole name is the same. */
export function uniqueNames(people: { name: string; surname: string; bib: number }[]) {
  const plain = (s: string) => s.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  return people.map((p) => {
    const others = people.filter((o) => o !== p && plain(o.name) === plain(p.name)).map((o) => plain(o.surname))
    if (!others.length) return p.name
    const letters = [...p.surname]
    const enough = letters.findIndex((_, i) => !others.some((o) => o.startsWith(plain(letters.slice(0, i + 1).join('')))))
    const surname = enough < 0 ? p.surname : letters.slice(0, enough + 1).join('')
    return [p.name, surname, others.includes(plain(p.surname)) && p.bib].filter(Boolean).join(' ')
  })
}

/** What may appear in a video anyone can post: no teasing. */
export const forSharing = (recap: PartyRecap): PartyRecap => ({ ...recap, awards: recap.awards.filter((a) => a.tone === 'kind') })
