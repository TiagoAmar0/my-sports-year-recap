import { cookies } from 'next/headers'
import { cache } from 'react'
import { dropHomeRoutes } from '@/lib/stats/places'
import { withBests } from '@/lib/strava/bests'
import { cleanActivities, type Activity } from '@/lib/strava/clean'
import { allow, db } from './db'
import { decrypt, sessionUserId } from './secrets'
import { StravaError, fetchDetails, fetchYear, revoke } from './strava'

export type User = { id: string; name: string }

export const currentUser = cache(async (): Promise<User | null> => {
  const id = sessionUserId((await cookies()).get('session')?.value)
  if (!id) return null
  const [user] = await db()<User[]>`update users set last_seen_at = now() where id = ${id} returning id::text, name`
  return user ?? null
})

/** Deletes everything about a person here, then removes our access on Strava. Returns whether Strava confirmed. */
export async function forget(id: string) {
  const [user] = await db()`delete from users where id = ${id} returning refresh_token`
  if (!user) return true
  return revoke(decrypt(user.refresh_token)).then(() => true, (error) => {
    console.error('Could not revoke Strava access', error)
    return false
  })
}

export class TooManyImports extends Error {}

/** A person's year, from Strava or a recent copy. 20 hours plus a daily clean-up keeps every copy under the two days we promise. */
export async function loadYear(id: string, year: number): Promise<Activity[]> {
  const sql = db()
  const [copy] = await sql`select activities from imports where user_id = ${id} and year = ${year} and fetched_at > now() - interval '20 hours'`
  if (copy) return copy.activities
  if (!(await allow(`import:${id}`, 10, 60))) throw new TooManyImports()
  let activities: Activity[]
  try {
    const list = dropHomeRoutes(cleanActivities(await fetchYear(id, year), year))
    activities = await withBests(list, await fetchDetails(id))
  } catch (error) {
    if (error instanceof StravaError && error.revoked) await sql`delete from users where id = ${id}`
    throw error
  }
  // Inserts nothing if the person deleted their account while this was loading.
  await sql`
    insert into imports (user_id, year, activities) select id, ${year}, ${sql.json(activities)} from users where id = ${id}
    on conflict (user_id, year) do update set activities = excluded.activities, fetched_at = now()`
  return activities
}
