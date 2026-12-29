import type { Activity, Sport } from '@/lib/strava/clean'
import { activeDates, hour, sportTotals, total, weekday } from './individual'
import type { Unit } from './party'
import { NOWHERE, findTrips } from './places'

export type Member = { id: string; name: string; bib: number; activities: Activity[] }
export type AwardId =
  | 'earlyBird' | 'nightOwl' | 'weekendWarrior' | 'lunchBreaker' | 'globetrotter' | 'soleSpecialist' | 'crowdFavourite' | 'allRounder'
  | 'longHauler' | 'sofaSpecialist' | 'hibernator' | 'creativeAccountant' | 'teamEngine' | 'freshLegs'
/** Facts only: party members can use different languages, so the words live in i18n.ts. */
export type AwardFacts = { value: number; sport?: Sport; unit?: Unit }
export type Award = AwardFacts & { member: string; id: AwardId; tone: 'kind' | 'tease' }

type Candidate = (AwardFacts & { /** When the highest value isn't what wins. */ score?: number }) | null
type Definition = { id: AwardId; tone: Award['tone']; judge: (m: Member, all: Member[]) => Candidate }

const visible = (m: Member) => m.activities.filter((a) => !a.private)
const atLeast = (min: number, value: number): Candidate => (value >= min ? { value } : null)
const score = (c: NonNullable<Candidate>) => c.score ?? c.value

/** Longest run of days off between two active days. */
function longestBreak(m: Member) {
  const dates = activeDates(m.activities).map((d) => Date.parse(d) / 86400_000)
  return Math.max(0, ...dates.slice(1).map((d, i) => d - dates[i] - 1))
}

/** Longest time in a sport nobody else in the party did. */
function soloSport(m: Member, all: Member[]) {
  const others = new Set<Sport>(all.filter((o) => o !== m).flatMap((o) => o.activities.map((a) => a.sport)))
  return sportTotals(m.activities).find((s) => s.sport !== 'other' && !others.has(s.sport))
}

// Anything about when or where someone trains only looks at activities that aren't "Only me".
const DEFINITIONS: Definition[] = [
  { id: 'earlyBird', tone: 'kind', judge: (m) => atLeast(3, visible(m).filter((a) => hour(a) >= 4 && hour(a) < 7).length) },
  { id: 'nightOwl', tone: 'kind', judge: (m) => atLeast(3, visible(m).filter((a) => hour(a) >= 21).length) },
  { id: 'weekendWarrior', tone: 'kind', judge: (m) => {
    const list = visible(m)
    return list.length >= 10 ? atLeast(0.4, list.filter((a) => weekday(a) >= 5).length / list.length) : null
  } },
  { id: 'lunchBreaker', tone: 'kind', judge: (m) => atLeast(5, visible(m).filter((a) => weekday(a) < 5 && hour(a) >= 12 && hour(a) < 14).length) },
  { id: 'globetrotter', tone: 'kind', judge: (m) => atLeast(1, findTrips(m.activities, () => NOWHERE)[0]?.away ?? 0) },
  { id: 'soleSpecialist', tone: 'kind', judge: (m, all) => {
    const s = soloSport(m, all)
    return s ? { value: s.moving, sport: s.sport } : null
  } },
  { id: 'crowdFavourite', tone: 'kind', judge: (m) => atLeast(10, m.activities.reduce((sum, a) => sum + a.kudos, 0)) },
  { id: 'allRounder', tone: 'kind', judge: (m) => atLeast(4, sportTotals(visible(m)).filter((s) => s.sport !== 'other').length) },
  { id: 'longHauler', tone: 'kind', judge: (m) => atLeast(2 * 3600, Math.max(0, ...visible(m).map((a) => a.moving))) },
  { id: 'sofaSpecialist', tone: 'tease', judge: (m) => {
    const active = activeDates(m.activities).length
    return active <= 120 ? { value: active, score: -active } : null // above that there's nothing lazy about it
  } },
  { id: 'hibernator', tone: 'tease', judge: (m) => atLeast(14, longestBreak(m)) },
  { id: 'creativeAccountant', tone: 'tease', judge: (m) => atLeast(5, m.activities.filter((a) => a.manual).length) },
]

const MAX = { kind: 2, tease: 1 }

/** Each award goes to its real winner, and everyone ends up with at least one kind award. */
export function giveAwards(members: Member[]): Award[] {
  const awards: Award[] = []
  const held = (member: string, tone: Award['tone']) => awards.filter((a) => a.member === member && a.tone === tone).length

  for (const { id, tone, judge } of DEFINITIONS) {
    const ranked = members
      .map((m) => ({ m, result: judge(m, members) }))
      .filter((r): r is { m: Member; result: NonNullable<Candidate> } => r.result !== null)
      .sort((a, b) => score(b.result) - score(a.result) || held(a.m.id, tone) - held(b.m.id, tone))
    const winner = ranked[0]
    // Not passed to the runner-up when the winner is full: it would no longer be true.
    if (winner && held(winner.m.id, tone) < MAX[tone]) {
      const { value, sport } = winner.result
      awards.push({ member: winner.m.id, id, tone, value, ...(sport && { sport }) })
    }
  }

  const group = total(members.flatMap((m) => m.activities))
  for (const m of members) {
    if (held(m.id, 'kind')) continue
    const own = total(m.activities)
    const shares = ([['moving', 'time'], ['distance', 'distance'], ['climb', 'climb'], ['count', 'count']] as const)
      .map(([key, unit]) => ({ unit, value: own[key], share: group[key] ? own[key] / group[key] : 0 }))
      .sort((a, b) => b.share - a.share)
    awards.push({
      member: m.id,
      tone: 'kind',
      ...(own.count ? { id: 'teamEngine' as const, value: shares[0].value, unit: shares[0].unit } : { id: 'freshLegs' as const, value: 0 }),
    })
  }
  return awards
}
