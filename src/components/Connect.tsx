import type { messages } from '@/lib/i18n'

/** Strava's own button file, at the size it asks for. */
export const ConnectButton = ({ invite }: { invite?: string }) => (
  <a className="block w-fit" href={`/api/auth/strava${invite ? `?${new URLSearchParams({ invite })}` : ''}`}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/connect-with-strava.svg" alt="Connect with Strava" width={237} height={48} />
  </a>
)

/** What we read and why. Strava asks for this wherever people connect. */
export const BeforeConnecting = ({ m }: { m: (typeof messages)['en']['home'] }) => (
  <section className="space-y-3">
    <h2 className="font-display text-3xl font-black uppercase">{m.before}</h2>
    <ul className="space-y-3 text-lg">
      {m.points.map((point) => <li key={point} className="border-t-2 border-ink pt-3">{point}</li>)}
    </ul>
    <p><a className="inline-flex min-h-11 items-center font-semibold underline" href="/privacy">{m.privacy}</a></p>
  </section>
)
