import { button } from '@/components/button'
import { BeforeConnecting, ConnectButton } from '@/components/Connect'
import { Credits } from '@/components/Credits'
import { Submit } from '@/components/Submit'
import { TeamConsent } from '@/components/TeamConsent'
import { messages } from '@/lib/i18n'
import { requestLang } from '@/lib/requestLang'
import { myParties } from '@/lib/server/party'
import { currentUser } from '@/lib/server/users'
import { create, open } from './actions'

export default async function PartyHome({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams
  const { home, notices, party: m } = messages[await requestLang()]
  const message = notice && Object.hasOwn(notices, notice) ? notices[notice as keyof typeof notices] : null
  const user = await currentUser()
  const mine = user ? await myParties(user.id) : []
  return (
    <main className="mx-auto max-w-lg">
      <header className="bg-cobalt text-paper">
        <h1 className="px-5 pt-8 pb-4 font-display text-7xl leading-[0.85] font-black uppercase">{m.title}</h1>
        <p className="px-5 pb-6 text-lg">{m.intro}</p>
        <div className="finish-line h-12" aria-hidden="true" />
      </header>
      <div className="space-y-8 p-5">
        {message && <p role="alert" className="border-2 border-ink bg-sun p-3 text-lg">{message}</p>}
        <form action={open} className="space-y-2">
          <label htmlFor="code" className="block font-display text-3xl font-black uppercase">{m.code}</label>
          <div className="flex gap-2">
            <input
              id="code" name="code" required maxLength={12} autoComplete="off" autoCapitalize="characters" spellCheck={false}
              className="min-h-14 w-full min-w-0 border-2 border-ink bg-white px-3 font-display text-3xl font-black tracking-wide uppercase"
            />
            <Submit className="w-auto! bg-ink text-paper">{m.enter}</Submit>
          </div>
        </form>
        {mine.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-display text-3xl font-black uppercase">{m.mine}</h2>
            <ul className="space-y-2">
              {mine.map((p) => (
                <li key={p.code}>
                  <a href={`/party/${p.code}`} className="block min-h-11 border-2 border-ink bg-white p-3">
                    <span className="font-display text-2xl font-black">{p.code}, {p.year}</span>
                    <span className="block">{p.names}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        {user ? (
          <section className="space-y-3">
            <h2 className="font-display text-3xl font-black uppercase">{m.create}</h2>
            <p className="text-lg">{m.createLine}</p>
            <TeamConsent m={m} action={create} label={m.agreeCreate} />
          </section>
        ) : (
          <>
            <section className="space-y-3">
              <p className="text-lg">{m.connect}</p>
              <ConnectButton />
            </section>
            <BeforeConnecting m={home} />
          </>
        )}
        {user && <a href="/recap" className={`${button} flex items-center justify-center border-2 border-ink`}>{home.open}</a>}
        <Credits />
      </div>
    </main>
  )
}
