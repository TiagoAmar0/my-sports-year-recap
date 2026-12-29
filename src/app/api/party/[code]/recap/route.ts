import { buildRecap, getParty } from '@/lib/server/party'
import { currentUser } from '@/lib/server/users'

export const maxDuration = 300

/** 200 when the recap is there, 202 while another phone's request is building it. */
export async function POST(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const user = await currentUser()
  const party = user && (await getParty((await params).code, user.id))
  if (!party?.me || !party.started) return new Response(null, { status: 404 })
  const result = await buildRecap(party.code)
  return new Response(null, { status: { built: 200, busy: 202, failed: 502 }[result] })
}
