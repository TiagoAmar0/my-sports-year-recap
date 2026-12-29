import { button } from '@/components/button'
import { BeforeConnecting, ConnectButton } from '@/components/Connect'
import { Credits } from '@/components/Credits'
import { APP_NAME, RECAP_YEAR } from '@/lib/config'
import { messages } from '@/lib/i18n'
import { requestLang } from '@/lib/requestLang'
import { currentUser } from '@/lib/server/users'

export default async function Home({ searchParams }: { searchParams: Promise<{ invite?: string; notice?: string }> }) {
  const { invite, notice } = await searchParams
  const { home: m, slides, notices, party } = messages[await requestLang()]
  const message = notice && Object.hasOwn(notices, notice) ? notices[notice as keyof typeof notices] : null
  const user = await currentUser()
  return (
    <main className="mx-auto max-w-lg">
      <header className="bg-cobalt text-paper">
        <div className="flex items-baseline justify-between gap-4 p-5 font-display text-2xl font-black uppercase">
          <p>{APP_NAME}</p>
          <p className="bg-sun px-3 text-ink">{RECAP_YEAR}</p>
        </div>
        <h1 className="px-5 pt-8 pb-6 font-display text-[clamp(4rem,22.5vw,7.5rem)] leading-[0.82] font-black uppercase">
          {slides.intro[0]}<br />{slides.intro[1]}
        </h1>
        <div className="finish-line h-12" aria-hidden="true" />
      </header>
      <div className="space-y-6 p-5">
        {message && <p role="alert" className="border-2 border-ink bg-sun p-3 text-lg">{message}</p>}
        <div className="flex flex-col items-start gap-3">
          {user ? (
            <a href="/recap" className={`${button} flex items-center justify-center bg-ink text-paper`}>{m.open}</a>
          ) : (
            <ConnectButton invite={invite} />
          )}
          {user && <a href="/party" className={`${button} flex items-center justify-center border-2 border-ink`}>{party.open}</a>}
          <a href="/demo" className="inline-flex min-h-11 items-center text-lg font-semibold underline">{m.demo}</a>
        </div>
        <BeforeConnecting m={m} />
        <Credits />
      </div>
    </main>
  )
}
