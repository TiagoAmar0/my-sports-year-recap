import { messages } from '@/lib/i18n'
import { requestLang } from '@/lib/requestLang'

export default async function Loading() {
  const m = messages[await requestLang()].account
  return (
    <main role="status" className="flex min-h-dvh flex-col justify-center gap-4 bg-cobalt p-5 text-paper">
      <h1 className="max-w-md font-display text-6xl leading-none font-black uppercase">{m.loading}</h1>
      <p className="text-lg">{m.loadingLine}</p>
      <div className="finish-line h-12 animate-roll motion-reduce:animate-none" aria-hidden="true" />
    </main>
  )
}
