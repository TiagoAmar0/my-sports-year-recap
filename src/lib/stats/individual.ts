import { DISTANCES, type Best, type Distance } from '@/lib/strava/bests'
import type { Activity, Sport } from '@/lib/strava/clean'
import { compare, persona, type Comparisons, type Persona } from './fun'
import { findTrips, type PlaceName, type Trip } from './places'

export type Totals = { count: number; moving: number; distance: number; climb: number }
export type Highlight = { name: string; sport: Sport; date: string; moving: number; distance: number; kudos: number }
/** Garmin devices behind the numbers, most used first, and whether they recorded everything. */
export type Garmin = { devices: string[]; all: boolean } | null
export type Recap = {
  year: number
  name: string
  soFar: boolean
  totals: Totals
  sports: ({ sport: Sport } & Totals)[]
  /** Seconds moving for each day of the year. */
  days: number[]
  activeDays: number
  streak: { days: number; from: string; to: string } | null
  /** Seconds moving, January first. */
  months: number[]
  /** Activities started, Monday first. */
  weekdays: number[]
  hours: number[]
  longest: Highlight | null
  kudos: Highlight | null
  trips: Trip[]
  garmin: Garmin
  bests: (Best & { name: string; date: string })[]
  races: Race[]
  /** Personal records on segments. */
  prs: number
  extremes: Extremes
  comparisons: Comparisons
  persona: Persona | null
}
export type Race = { name: string; sport: Sport; date: string; distance: number; seconds: number }
type Moment = { name: string; date: string; /** Local, 24-hour. */ time: string }
export type Extremes = {
  early: Moment | null
  late: Moment | null
  high: { name: string; date: string; metres: number } | null
  rest: { days: number; from: string; to: string } | null
}

export const total = (activities: Activity[]): Totals => ({
  count: activities.length,
  moving: activities.reduce((sum, a) => sum + a.moving, 0),
  distance: activities.reduce((sum, a) => sum + a.distance, 0),
  climb: activities.reduce((sum, a) => sum + a.climb, 0),
})

export function garminDevices(activities: Activity[]): Garmin {
  const byDevice = Object.groupBy(activities, (a) => a.garmin ?? '')
  const devices = Object.keys(byDevice).filter(Boolean).sort((a, b) => byDevice[b]!.length - byDevice[a]!.length)
  return devices.length ? { devices, all: !byDevice[''] } : null
}

const DAY = 86400_000
const utcDay = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00:00Z`)

/** Distinct local dates with an activity, in order. */
export const activeDates = (activities: Activity[]) => [...new Set(activities.map((a) => a.start.slice(0, 10)))].sort()

export function longestStreak(dates: string[]): Recap['streak'] {
  let best: Recap['streak'] = null
  let from = 0
  dates.forEach((date, i) => {
    if (i > 0 && utcDay(date) - utcDay(dates[i - 1]) > DAY) from = i
    const days = i - from + 1
    if (days > (best?.days ?? 0)) best = { days, from: dates[from], to: date }
  })
  return best
}

export const weekday = (a: Activity) => (new Date(utcDay(a.start)).getUTCDay() + 6) % 7
export const hour = (a: Activity) => Number(a.start.slice(11, 13))

export function sportTotals(activities: Activity[]) {
  return Object.entries(Object.groupBy(activities, (a) => a.sport))
    .map(([sport, list]) => ({ sport: sport as Sport, ...total(list!) }))
    .sort((a, b) => b.moving - a.moving)
}

function highlight(activities: Activity[], score: (a: Activity) => number): Highlight | null {
  const best = activities.filter((a) => !a.private && score(a) > 0).toSorted((a, b) => score(b) - score(a))[0]
  if (!best) return null
  const { name, sport, start, moving, distance, kudos } = best
  return { name: name!, sport, date: start.slice(0, 10), moving, distance, kudos }
}

/** Strava sends midnight and one second when someone hides their start time. */
export const startsHidden = (a: Activity) => a.start.endsWith('T00:00:01')

/** Longest run of days off between two active days. */
export function longestBreak(activities: Activity[]): Extremes['rest'] {
  const dates = activeDates(activities)
  let best: Extremes['rest'] = null
  for (let i = 1; i < dates.length; i++) {
    const [from, to] = [utcDay(dates[i - 1]) + DAY, utcDay(dates[i]) - DAY]
    const days = (to - from) / DAY + 1
    if (days > (best?.days ?? 0)) best = { days, from: new Date(from).toISOString().slice(0, 10), to: new Date(to).toISOString().slice(0, 10) }
  }
  return best
}

/** Best time at each distance, shortest distance first. */
export const bestTimes = (activities: Activity[]): Recap['bests'] =>
  (Object.keys(DISTANCES) as Distance[]).flatMap((distance) =>
    activities.flatMap((a) => (a.bests ?? []).filter((b) => b.distance === distance).map((b) => ({ ...b, name: a.name!, date: a.start.slice(0, 10) })))
      .sort((a, b) => a.seconds - b.seconds)
      .slice(0, 1))

function findExtremes(activities: Activity[]): Extremes {
  const shown = activities.filter((a) => !a.private)
  const first = (list: Activity[], score: (a: Activity) => number) => list.toSorted((a, b) => score(a) - score(b))[0]
  const minutes = (a: Activity) => hour(a) * 60 + Number(a.start.slice(14, 16))
  const moment = (a?: Activity) => (a ? { name: a.name!, date: a.start.slice(0, 10), time: a.start.slice(11, 16) } : null)
  const timed = shown.filter((a) => !startsHidden(a))
  const top = first(shown.filter((a) => a.high !== null), (a) => -a.high!)
  return {
    early: moment(first(timed.filter((a) => hour(a) >= 4 && hour(a) < 10), minutes)),
    // Until 4 am still belongs to the night before.
    late: moment(first(timed.filter((a) => hour(a) >= 19 || hour(a) < 4), (a) => -((minutes(a) + 20 * 60) % 1440))),
    high: top ? { name: top.name!, date: top.start.slice(0, 10), metres: top.high! } : null,
    rest: longestBreak(activities),
  }
}

/** True until the whole year has finished everywhere on Earth. */
export const isSoFar = (year: number, now: Date) => now.getTime() < Date.UTC(year + 1, 0, 1, 12)

export function buildRecap(name: string, activities: Activity[], year: number, now: Date, placeName: PlaceName): Recap {
  const dates = activeDates(activities)
  const yearStart = Date.UTC(year, 0, 1)
  const days = Array<number>((Date.UTC(year + 1, 0, 1) - yearStart) / DAY).fill(0)
  const months = Array<number>(12).fill(0)
  const weekdays = Array<number>(7).fill(0)
  const hours = Array<number>(24).fill(0)
  for (const a of activities) {
    days[(utcDay(a.start) - yearStart) / DAY] += a.moving
    months[Number(a.start.slice(5, 7)) - 1] += a.moving
    weekdays[weekday(a)]++
    hours[hour(a)]++
  }
  return {
    year,
    name,
    soFar: isSoFar(year, now),
    totals: total(activities),
    sports: sportTotals(activities),
    days,
    activeDays: dates.length,
    streak: longestStreak(dates),
    months,
    weekdays,
    hours,
    longest: highlight(activities, (a) => a.moving),
    kudos: highlight(activities, (a) => a.kudos),
    trips: findTrips(activities, placeName),
    garmin: garminDevices(activities),
    bests: bestTimes(activities),
    races: activities.filter((a) => a.race).map((a) => ({ name: a.name!, sport: a.sport, date: a.start.slice(0, 10), distance: a.distance, seconds: a.elapsed })),
    prs: activities.reduce((sum, a) => sum + a.prs, 0),
    extremes: findExtremes(activities),
    comparisons: compare(activities),
    persona: persona(activities),
  }
}
