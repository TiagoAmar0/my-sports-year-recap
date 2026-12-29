import type { Activity } from '@/lib/strava/clean'
import { activeDates, hour, sportTotals, startsHidden, total, weekday } from './individual'
import { findTrips, km, NOWHERE, type Point } from './places'

const EVEREST = 8849
const MATCH = 90 * 60
const LISBON: Point = [38.72, -9.14]
/** Straight-line distance from Lisbon, nearest first. */
const CITIES = ([
  ['Évora', 'Évora', 38.57, -7.91], ['Porto', 'Porto', 41.15, -8.61], ['Madrid', 'Madrid', 40.42, -3.7], ['Barcelona', 'Barcelona', 41.39, 2.17],
  ['Paris', 'Paris', 48.86, 2.35], ['Rome', 'Roma', 41.9, 12.5], ['Berlin', 'Berlim', 52.52, 13.4], ['Athens', 'Atenas', 37.98, 23.73],
  ['Moscow', 'Moscovo', 55.76, 37.62], ['New York', 'Nova Iorque', 40.71, -74.01], ['Rio de Janeiro', 'Rio de Janeiro', -22.91, -43.17],
  ['Cape Town', 'Cidade do Cabo', -33.92, 18.42], ['Tokyo', 'Tóquio', 35.68, 139.69], ['Sydney', 'Sydney', -33.87, 151.21],
] as const).map(([en, pt, ...at]) => ({ city: { en, pt }, away: km(LISBON, at) })).sort((a, b) => a.away - b.away)

export type Comparisons = {
  everests: number | null
  /** The furthest city from Lisbon this year's distance would reach. */
  reach: { en: string; pt: string } | null
  /** Football matches, back to back. */
  matches: number | null
}

export function compare(activities: Activity[]): Comparisons {
  const { climb, distance, moving } = total(activities)
  const matches = Math.floor(moving / MATCH)
  return {
    everests: Math.round((climb / EVEREST) * 10) / 10 || null,
    reach: CITIES.findLast((c) => c.away * 1000 <= distance)?.city ?? null,
    matches: matches || null,
  }
}

export const PERSONAS = ['goat', 'diesel', 'clock', 'alarm', 'owl', 'swissKnife', 'bibs', 'records', 'passport', 'round'] as const
export type PersonaId = (typeof PERSONAS)[number]
/** Facts only, like the awards. */
export type Persona = { id: PersonaId; value: number }

/** The most extreme thing about someone's year. Each score is "how far past typical": 1 is already a clear yes. */
export function persona(activities: Activity[]): Persona | null {
  const shown = activities.filter((a) => !a.private)
  if (shown.length < 5) return null
  const timed = shown.filter((a) => !startsHidden(a))
  const share = (list: Activity[], pick: (a: Activity) => boolean) => (list.length ? list.filter(pick).length / list.length : 0)
  const measured = shown.filter((a) => a.distance >= 3000 && !a.race && !a.manual)
  const { climb, distance } = total(shown.filter((a) => a.climb > 0 && a.distance > 0))
  const value: Record<PersonaId, number> = {
    goat: distance >= 50_000 ? climb / (distance / 1000) : 0,
    diesel: total(shown).moving / shown.length / 60,
    clock: activeDates(activities).length,
    alarm: share(timed, (a) => hour(a) >= 4 && hour(a) < 7),
    owl: share(timed, (a) => hour(a) >= 21 || hour(a) < 4),
    swissKnife: sportTotals(shown).filter((s) => s.sport !== 'other' && s.count >= 3).length,
    bibs: shown.filter((a) => a.race).length,
    records: shown.reduce((sum, a) => sum + a.prs, 0),
    passport: findTrips(activities, () => NOWHERE).length,
    round: measured.length >= 10 ? share(measured, (a) => a.distance % 1000 < 60) : 0,
  }
  const typical: Record<PersonaId, number> = {
    goat: 22, diesel: 100, clock: 220, alarm: 0.4, owl: 0.25, swissKnife: 5, bibs: 5, records: 150, passport: 4, round: 0.35,
  }
  const id = PERSONAS.toSorted((a, b) => value[b] / typical[b] - value[a] / typical[a])[0]
  return { id, value: value[id] }
}
