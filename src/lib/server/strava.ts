import type { StravaDetail } from '@/lib/strava/bests'
import type { StravaActivity } from '@/lib/strava/clean'
import { db } from './db'
import { env } from './env'
import { decrypt, encrypt, webhookSecret } from './secrets'

// Tests point this at a made-up Strava. From 2027 the API moves to https://api-v3.strava.com (without /api/v3).
const SITE = process.env.STRAVA_URL ?? 'https://www.strava.com'
const API = `${SITE}/api/v3`

type Tokens = { access_token: string; refresh_token: string; expires_at: number }
type Athlete = { id: number; firstname?: string | null; lastname?: string | null }

export class StravaError extends Error {
  constructor(readonly status: number, readonly errors: { field?: string; code?: string }[]) {
    super(`Strava answered ${status} ${JSON.stringify(errors)}`)
  }
  /** The person removed our access. A wrong app password must not look like this, or everyone would be deleted. */
  get revoked() {
    return this.errors.some((e) => (e.field === 'access_token' || e.field === 'refresh_token') && e.code === 'invalid')
  }
}

async function call(url: string, init: RequestInit = {}) {
  const response = await fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(20_000) })
  if (response.ok) return response
  const body = await response.json().catch(() => null)
  throw new StravaError(response.status, Array.isArray(body?.errors) ? body.errors : [])
}

const app = () => ({ client_id: env('STRAVA_CLIENT_ID'), client_secret: env('STRAVA_CLIENT_SECRET') })
const form = (values: Record<string, string>) => ({ method: 'POST', body: new URLSearchParams(values) })

export const authorizeUrl = (redirect_uri: string, state: string) =>
  `${SITE}/oauth/authorize?${new URLSearchParams({
    client_id: env('STRAVA_CLIENT_ID'), redirect_uri, response_type: 'code', approval_prompt: 'auto', scope: 'read,activity:read_all', state,
  })}`

export async function exchangeCode(code: string): Promise<Tokens & { athlete: Athlete }> {
  return (await call(`${SITE}/oauth/token`, form({ ...app(), code, grant_type: 'authorization_code' }))).json()
}

export async function revoke(refreshToken: string) {
  const { client_id, client_secret } = app()
  const headers = { Authorization: `Basic ${Buffer.from(`${client_id}:${client_secret}`).toString('base64')}` }
  await call(`${SITE}/oauth/revoke`, { ...form({ token: refreshToken, token_type_hint: 'refresh_token' }), headers })
}

/** Strava cancels the old refresh token as soon as it gives a new one, so the row stays locked while we swap them. */
const accessToken = (userId: string) =>
  db().begin(async (sql) => {
    const [user] = await sql`select access_token, refresh_token, token_expires_at from users where id = ${userId} for update`
    if (!user) throw new Error('This person is no longer connected')
    if (user.token_expires_at.getTime() > Date.now() + 5 * 60_000) return decrypt(user.access_token)
    const response = await call(`${SITE}/oauth/token`, form({ ...app(), grant_type: 'refresh_token', refresh_token: decrypt(user.refresh_token) }))
    const fresh: Tokens = await response.json()
    await sql`
      update users set access_token = ${encrypt(fresh.access_token)}, refresh_token = ${encrypt(fresh.refresh_token)},
        token_expires_at = ${new Date(fresh.expires_at * 1000)} where id = ${userId}`
    return fresh.access_token
  })

/** One activity's own page, the only place with best times. */
export async function fetchDetails(userId: string) {
  const headers = { Authorization: `Bearer ${await accessToken(userId)}` }
  return async (id: number): Promise<StravaDetail> => (await call(`${API}/activities/${id}`, { headers })).json()
}

/** Everything that started in `year`, plus a day on each side, because Strava filters by UTC and we go by local date. */
export async function fetchYear(userId: string, year: number) {
  const headers = { Authorization: `Bearer ${await accessToken(userId)}` }
  const DAY = 86400
  const after = Date.UTC(year, 0, 1) / 1000 - DAY
  const before = Date.UTC(year + 1, 0, 1) / 1000 + DAY
  const all: StravaActivity[] = []
  for (let page = 1; ; page++) {
    const list: StravaActivity[] = await (await call(`${API}/athlete/activities?after=${after}&before=${before}&per_page=200&page=${page}`, { headers })).json()
    // Strava may return short pages before the last one. Only an empty page means the end.
    if (!list.length) return all
    all.push(...list)
  }
}

/** Asks Strava to tell us about deleted activities and removed access. Strava allows one subscription per app. */
export async function ensureWebhook(origin: string) {
  const url = `${API}/push_subscriptions`
  const callback_url = `${origin}/api/strava/webhook/${webhookSecret()}`
  const query = new URLSearchParams(app())
  const existing: { id: number; callback_url: string }[] = await (await call(`${url}?${query}`)).json()
  if (existing.some((s) => s.callback_url === callback_url)) return
  for (const { id } of existing) await call(`${url}/${id}?${query}`, { method: 'DELETE' })
  await call(url, form({ ...app(), callback_url, verify_token: webhookSecret() }))
}
