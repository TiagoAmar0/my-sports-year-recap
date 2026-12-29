import { getParty, importFor } from '@/lib/server/party'
import { currentUser } from '@/lib/server/users'

export const maxDuration = 120

/** Called by each person's own phone when they enter the lobby. */
export async function POST(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const user = await currentUser()
  const party = user && (await getParty((await params).code, user.id))
  if (!user || !party?.me) return new Response(null, { status: 404 })
  try {
    await importFor(party, user.id)
    return new Response(null, { status: 204 })
  } catch (error) {
    console.error('Lobby import failed', error)
    return new Response(null, { status: 502 })
  }
}
