import type { Activity, Sport } from '@/lib/strava/clean'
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
  }
}
