import type { NextRequest } from 'next/server'

/** Strava only sends people back to the live address, so use that even when the request came through another one. */
export const siteOrigin = (request: NextRequest) =>
  process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : request.nextUrl.origin
