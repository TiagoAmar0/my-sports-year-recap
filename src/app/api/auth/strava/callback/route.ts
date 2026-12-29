import { NextResponse, type NextRequest } from 'next/server'
import { db } from '@/lib/server/db'
import { siteOrigin } from '@/lib/server/origin'
import { encrypt, inviteCode, same, sessionMaxAge, sessionToken } from '@/lib/server/secrets'
import { StravaError, exchangeCode, revoke } from '@/lib/server/strava'

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const state = params.get('state') ?? ''
  const invite = state.split('.')[1] ?? ''
  const cookie = request.cookies.get('login')?.value
  const go = (path: string) => {
    const response = NextResponse.redirect(`${siteOrigin(request)}${path}`)
    response.cookies.set('login', '', { maxAge: 0, path: '/api/auth/strava' })
    return response
  }
  const back = (notice: string) => go(`/?${new URLSearchParams({ notice, ...(invite && { invite }) })}`)

  if (!cookie || !same(cookie, state)) return back('browser')
  const code = params.get('code')
  if (!code) return back('denied')

  try {
    const { athlete, ...tokens } = await exchangeCode(code)
    const sql = db()
    const [party] = await sql`select code, started from parties where code = ${invite}`
    const [{ welcome }] = await sql`
      select ${same(invite, inviteCode()) || party?.started === false} or exists (select from users where id = ${athlete.id}) or not exists (select from users) as welcome`
    const canRead = /activity:read/.test(params.get('scope') ?? '')
    if (!welcome || !canRead) {
      await revoke(tokens.refresh_token)
      return back(welcome ? 'scope' : 'invite')
    }
    const user = {
      id: athlete.id,
      name: athlete.firstname?.trim() || athlete.lastname?.trim() || 'Athlete',
      surname: (athlete.firstname?.trim() && athlete.lastname?.trim()) || '',
      access_token: encrypt(tokens.access_token),
      refresh_token: encrypt(tokens.refresh_token),
      token_expires_at: new Date(tokens.expires_at * 1000),
    }
    await sql`
      insert into users ${sql(user)}
      on conflict (id) do update set name = excluded.name, surname = excluded.surname, access_token = excluded.access_token, refresh_token = excluded.refresh_token,
        token_expires_at = excluded.token_expires_at, last_seen_at = now()`
    // They may have changed what we can see.
    await sql`delete from imports where user_id = ${athlete.id}`
    const response = go(party ? `/party/${party.code}` : '/recap')
    response.cookies.set('session', sessionToken(String(athlete.id)), { httpOnly: true, secure: true, sameSite: 'lax', maxAge: sessionMaxAge, path: '/' })
    return response
  } catch (error) {
    console.error('Strava login failed', error)
    return back(error instanceof StravaError && error.status === 403 ? 'full' : 'failed')
  }
}
