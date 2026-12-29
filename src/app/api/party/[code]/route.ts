import { getParty } from '@/lib/server/party'
import { currentUser } from '@/lib/server/users'

type Context = { params: Promise<{ code: string }> }

/** What the lobby shows. Phones ask every few seconds. */
export async function GET(_: Request, { params }: Context) {
  const user = await currentUser()
  const party = user && (await getParty((await params).code, user.id))
  return party?.me ? Response.json(party) : new Response(null, { status: 404 })
}
