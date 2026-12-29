import type { NextRequest } from 'next/server'
import { db } from '@/lib/server/db'
import { env } from '@/lib/server/env'
import { siteOrigin } from '@/lib/server/origin'
import { same } from '@/lib/server/secrets'
import { ensureWebhook } from '@/lib/server/strava'
import { forget } from '@/lib/server/users'

/** Runs every day, started by Vercel (see vercel.json). */
export async function GET(request: NextRequest) {
  if (!same(request.headers.get('authorization') ?? '', `Bearer ${env('CRON_SECRET')}`)) return new Response(null, { status: 401 })
  const sql = db()
  const { count: imports } = await sql`delete from imports where fetched_at < now() - interval '20 hours'`
  await sql`delete from parties p where not exists (select from party_members m where m.code = p.code)`
  await sql`delete from rate_limits where resets_at < now()`
  const unused = await sql`select id::text from users where last_seen_at < now() - interval '90 days'`
  for (const { id } of unused) await forget(id)
  await ensureWebhook(siteOrigin(request))
  return Response.json({ imports, users: unused.length })
}
