import postgres from 'postgres'
import { env } from './env'

let client: postgres.Sql | undefined

export function db() {
  if (client) return client
  const url = new URL(env('POSTGRES_URL'))
  url.search = '' // Vercel adds options that Postgres itself rejects
  // Supabase's shared connection pool doesn't support prepared statements.
  return (client = postgres(url.href, { prepare: false, max: 5, idle_timeout: 20, ssl: url.hostname === 'localhost' ? false : 'require' }))
}

/** Counts a hit and says whether it is within `max` per `minutes`. */
export async function allow(key: string, max: number, minutes: number) {
  const until = new Date(Date.now() + minutes * 60_000)
  const [{ hits }] = await db()`
    insert into rate_limits as r (key, hits, resets_at) values (${key}, 1, ${until})
    on conflict (key) do update set
      hits = case when r.resets_at < now() then 1 else r.hits + 1 end,
      resets_at = case when r.resets_at < now() then excluded.resets_at else r.resets_at end
    returning hits`
  return hits <= max
}
