import type { NextRequest } from 'next/server'
import { db } from '@/lib/server/db'
import { same, webhookSecret } from '@/lib/server/secrets'

type Params = { params: Promise<{ secret: string }> }

/** Strava checks the address once, when the subscription is made. */
export async function GET(request: NextRequest, { params }: Params) {
  const query = request.nextUrl.searchParams
  if (!same((await params).secret, webhookSecret()) || query.get('hub.verify_token') !== webhookSecret()) return new Response(null, { status: 404 })
  return Response.json({ 'hub.challenge': query.get('hub.challenge') })
}

/** Something changed on Strava: drop our copy, and the next visit fetches a fresh one. */
export async function POST(request: NextRequest, { params }: Params) {
  if (!same((await params).secret, webhookSecret())) return new Response(null, { status: 404 })
  const event = await request.json().catch(() => null)
  const id = event?.owner_id
  if (!Number.isSafeInteger(id)) return new Response(null, { status: 400 })
  if (String(event.updates?.authorized) === 'false') await db()`delete from users where id = ${id}`
  else await db()`delete from imports where user_id = ${id}`
  return new Response(null, { status: 200 })
}
