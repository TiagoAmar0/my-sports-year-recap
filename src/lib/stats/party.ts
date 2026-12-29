import { DISTANCES, type Distance } from '@/lib/strava/bests'
import { BY_DISTANCE, overlapSeconds, type Activity, type Sport } from '@/lib/strava/clean'
import { giveAwards, type Award, type Member } from './awards'
import { activeDates, bestTimes, garminDevices, isSoFar, longestStreak, total, type Garmin } from './individual'
import { findTrips, km, type PlaceName, type Trip } from './places'

export type Unit = 'time' | 'distance' | 'climb' | 'days' | 'count'
export type Row = { member: string; value: number; rank: number; /** Share typed in by hand, 0 to 1. */ manual: number }
/** With `clock` the smallest value wins. */
export type Board = { unit: Unit | 'clock'; rows: Row[] }
export type BoardId = Exclude<Unit, 'distance'> | 'streak'
export type Contribution = { unit: Unit; total: number; parts: { /** Null when hidden for sharing. */ member: string | null; value: number; share: number }[] }
export type PartyRecap = {
  year: number
  soFar: boolean
  members: { id: string; name: string; bib: number }[]
  boards: (Board & { id: BoardId })[]
  sportBoards: (Board & { sport: Sport })[]
  /** Best running times. */
  timeBoards: (Board & { distance: Distance })[]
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

function rank(members: Member[], measure: Measure, pick: (a: Activity) => boolean = () => true): Row[] {
  const rows = members
    .map((m) => {
      const list = m.activities.filter(pick)
      const value = measure(list)
      const recorded = measure(list.filter((a) => !a.manual))
      return { member: m.id, value, manual: value > 0 ? 1 - recorded / value : 0 }
    })
    .sort((a, b) => b.value - a.value)
  return ranked(rows)
}

/** Equal results share a rank: 1, 2, 2, 4. */
const ranked = (rows: Omit<Row, 'rank'>[]): Row[] => rows.map((row) => ({ ...row, rank: 1 + rows.findIndex((r) => r.value === row.value) }))

function bestDuo(members: Member[]): PartyRecap['duo'] {
  let best: PartyRecap['duo'] = null
  members.forEach((a, i) => {
    for (const b of members.slice(i + 1)) {
      // Private and virtual activities have no location, so they can't match.
      const count = a.activities.filter((x) => x.at && b.activities.some((y) => y.at && overlapSeconds(x, y) > 0 && km(x.at!, y.at) <= 0.5)).length
      if (count > (best?.count ?? 0)) best = { members: [a.id, b.id], count }
    }
  })
  return best
}

export function buildPartyRecap(members: Member[], year: number, now: Date, placeName: PlaceName): PartyRecap {
  const everyone = members.flatMap((m) => m.activities)
  const board = (id: BoardId, unit: Unit, measure: Measure) => ({ id, unit, rows: rank(members, measure) })

  const sports = [...new Set(everyone.map((a) => a.sport))].filter((s) => s !== 'other')
  const sportBoards = sports
    .map((sport) => {
      const unit: Unit = BY_DISTANCE.has(sport) ? 'distance' : 'time'
      const rows = rank(members, measures[unit], (a) => a.sport === sport).filter((r) => r.value > 0)
      return { sport, unit, rows }
    })
    .filter((b) => b.rows.length >= 2)
    .sort((a, b) => b.rows.length - a.rows.length)

  const times = members.map((m) => ({ member: m.id, bests: bestTimes(m.activities) }))
  const timeBoards = (Object.keys(DISTANCES) as Distance[])
    .map((distance) => {
      const rows = times.flatMap(({ member, bests }) => bests.filter((b) => b.distance === distance).map((b) => ({ member, value: b.seconds, manual: 0 })))
      return { distance, unit: 'clock' as const, rows: ranked(rows.sort((a, b) => a.value - b.value)) }
    })
    .filter((b) => b.rows.length >= 2)

  const contribution = (unit: Unit): Contribution => {
    const values = members.map((m) => ({ member: m.id, value: measures[unit](m.activities) }))
    const sum = values.reduce((s, v) => s + v.value, 0)
    return { unit, total: sum, parts: values.map((v) => ({ ...v, share: sum ? v.value / sum : 0 })) }
  }

  return {
    year,
    soFar: isSoFar(year, now),
    members: members.map(({ id, name, bib }) => ({ id, name, bib })),
    boards: [
      board('time', 'time', measures.time),
      board('days', 'days', measures.days),
      board('climb', 'climb', measures.climb),
      board('streak', 'days', (list) => longestStreak(activeDates(list))?.days ?? 0),
      board('count', 'count', measures.count),
    ].filter((b) => b.rows.some((r) => r.value > 0)),
    sportBoards,
    timeBoards,
    awards: giveAwards(members),
    duo: bestDuo(members),
    trips: members
      .flatMap((m) => findTrips(m.activities, placeName).map((t) => ({ ...t, route: [], member: m.id }))) // the team sees places, never routes
      .sort((a, b) => b.away - a.away)
      .slice(0, 8),
    contributions: (['time', 'distance', 'climb', 'days', 'count'] as const).map(contribution).filter((c) => c.total > 0),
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

/** What may appear in a video anyone can post: top 3 only, no teasing, and only the top contributor named. */
export function forSharing(recap: PartyRecap): PartyRecap {
  const top = <T extends Board>(b: T): T => ({ ...b, rows: b.rows.filter((r) => r.rank <= 3 && r.value > 0).slice(0, 3) })
  return {
    ...recap,
    boards: recap.boards.map(top),
    sportBoards: recap.sportBoards.map(top),
    timeBoards: recap.timeBoards.map(top),
    awards: recap.awards.filter((a) => a.tone === 'kind'),
    contributions: recap.contributions.map((c) => ({
      ...c,
      // Sorted, because member order would give the names away.
      parts: c.parts.toSorted((a, b) => b.share - a.share).map((p, i) => (i === 0 ? p : { ...p, member: null })),
    })),
  }
}
