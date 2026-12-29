import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { BuildTeamRecap } from '@/components/BuildTeamRecap'
import { BeforeConnecting, ConnectButton } from '@/components/Connect'
import { Credits } from '@/components/Credits'
import { Lobby } from '@/components/Lobby'
import { RecapView } from '@/components/RecapView'
import { Submit } from '@/components/Submit'
import { TeamConsent } from '@/components/TeamConsent'
import { TeamControls } from '@/components/TeamControls'
import { messages } from '@/lib/i18n'
import { requestLang } from '@/lib/requestLang'
import { allow } from '@/lib/server/db'
import { PARTY_MAX, cleanCode, getParty, savedRecap } from '@/lib/server/party'
import { sign } from '@/lib/server/secrets'
import { currentUser } from '@/lib/server/users'
import { join, refresh } from '../actions'

export default async function PartyPage({ params }: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await params).code)
  const user = await currentUser()
  const party = code && (await getParty(code, user?.id ?? null))
  // Slows down anyone guessing codes. Members aren't counted.
  if (!party || !party.me) {
    const ip = (await headers()).get('x-real-ip') ?? 'unknown'
    if (!(await allow(`party:${sign('ip', ip)}`, 40, 15))) redirect('/party?notice=busy')
  }
  if (!party) redirect('/party?notice=partyGone')
  const { home, party: m } = messages[await requestLang()]

  if (!party.me) {
    const closed = party.started ? m.started : party.members.length >= PARTY_MAX ? m.full : null
    return (
      <main className="mx-auto max-w-lg">
        <header className="bg-cobalt text-paper">
          <h1 className="px-5 pt-8 pb-4 font-display text-7xl leading-[0.85] font-black uppercase">{m.invited}</h1>
          <p className="px-5 pb-6 text-lg">{m.intro}</p>
          <div className="finish-line h-12" aria-hidden="true" />
        </header>
        <div className="space-y-8 p-5">
          {closed && <p role="alert" className="border-2 border-ink bg-sun p-3 text-lg">{closed}</p>}
          {/* Also when closed: a member whose login ran out gets back in this way. */}
          {!user && <><ConnectButton invite={party.code} /><BeforeConnecting m={home} /></>}
          {user && !closed && <TeamConsent m={m} action={join.bind(null, party.code)} label={m.agreeJoin} />}
          {user && <p><a className="inline-flex min-h-11 items-center font-semibold underline" href="/party">{m.title}</a></p>}
          <Credits />
        </div>
      </main>
    )
  }
  if (!party.started) return <Lobby party={party} />

  const host = party.me === party.host
  const saved = party.built ? await savedRecap(party.code) : null
  if (!saved) return <BuildTeamRecap code={party.code} host={host} />
  return (
    <RecapView party={saved.recap}>
      {saved.missing.length > 0 && (
        <form action={refresh.bind(null, party.code)} className="space-y-3 border-2 border-ink bg-sun p-3">
          <p>{m.missing(saved.missing.join(', '))}</p>
          <Submit className="bg-ink text-paper">{m.refresh}</Submit>
        </form>
      )}
      <TeamControls code={party.code} host={host} started />
    </RecapView>
  )
}
