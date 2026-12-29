import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { button } from '@/components/button'
import { Credits } from '@/components/Credits'
import { InviteButton } from '@/components/InviteButton'
import { RecapView } from '@/components/RecapView'
import { RECAP_YEAR } from '@/lib/config'
import { messages } from '@/lib/i18n'
import { requestLang } from '@/lib/requestLang'
import { inviteCode } from '@/lib/server/secrets'
import { StravaError } from '@/lib/server/strava'
import { TooManyImports, currentUser, forget, loadYear } from '@/lib/server/users'
import { buildRecap } from '@/lib/stats/individual'
import { placeName } from '@/lib/stats/placeName'
import type { Activity } from '@/lib/strava/clean'

export const maxDuration = 120

async function deleteMyData() {
  'use server'
  const user = await currentUser()
  const confirmed = user ? await forget(user.id) : true
  ;(await cookies()).delete('session')
  redirect(`/?notice=${confirmed ? 'deleted' : 'deletedOnly'}`)
}

export default async function RecapPage() {
  const user = await currentUser()
  if (!user) redirect('/')
  const all = messages[await requestLang()]
  const m = all.account

  let activities: Activity[] | undefined
  let problem: 'failed' | 'busy' | 'revoked' = 'failed'
  try {
    activities = await loadYear(user.id, RECAP_YEAR)
  } catch (error) {
    console.error('Import failed', error)
    if (error instanceof StravaError && error.revoked) problem = 'revoked'
    else if (error instanceof TooManyImports || (error instanceof StravaError && error.status === 429)) problem = 'busy'
  }
  if (problem === 'revoked') redirect('/?notice=revoked')

  const account = (
    <>
      <a href="/party" className={`${button} flex items-center justify-center bg-cobalt text-white`}>{all.party.open}</a>
      <InviteButton path={`/?invite=${inviteCode()}`} label={m.invite} text={m.inviteText} />
      <p><a className="inline-flex min-h-11 items-center font-semibold underline" href={`https://www.strava.com/athletes/${user.id}`}>View on Strava</a></p>
      <details>
        <summary className="min-h-11 cursor-pointer content-center font-semibold underline">{m.remove}</summary>
        <form action={deleteMyData} className="space-y-3 pt-2">
          <p>{m.removeLine}</p>
          <button className={`${button} bg-ink text-paper`}>{m.removeNow}</button>
        </form>
      </details>
      <p><a className="inline-flex min-h-11 items-center underline" href="/privacy">{all.home.privacy}</a></p>
    </>
  )
  if (!activities) {
    return (
      <main className="mx-auto max-w-md space-y-5 p-5">
        <h1 className="font-display text-5xl font-black uppercase">{m.failedTitle}</h1>
        <p role="alert" className="border-2 border-ink bg-sun p-3 text-lg">{all.notices[problem]}</p>
        <a href="/recap" className={`${button} flex items-center justify-center bg-ink text-paper`}>{m.retry}</a>
        {account}
        <Credits />
      </main>
    )
  }
  return <RecapView recap={buildRecap(user.name, activities, RECAP_YEAR, new Date(), placeName)}>{account}</RecapView>
}
