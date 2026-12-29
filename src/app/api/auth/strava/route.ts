import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { allow } from '@/lib/server/db'
import { siteOrigin } from '@/lib/server/origin'
import { sign } from '@/lib/server/secrets'
import { authorizeUrl } from '@/lib/server/strava'

/** Sends the person to Strava. The invite travels in `state`, so it survives if the browser loses the cookie. */
export async function GET(request: NextRequest) {
  const origin = siteOrigin(request)
  const ip = request.headers.get('x-real-ip') ?? 'unknown'
  if (!(await allow(`login:${sign('ip', ip)}`, 20, 15))) return NextResponse.redirect(`${origin}/?notice=busy`)
  const state = `${randomBytes(16).toString('base64url')}.${request.nextUrl.searchParams.get('invite') ?? ''}`
  const response = NextResponse.redirect(authorizeUrl(`${origin}/api/auth/strava/callback`, state))
  response.cookies.set('login', state, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 600, path: '/api/auth/strava' })
  return response
}
