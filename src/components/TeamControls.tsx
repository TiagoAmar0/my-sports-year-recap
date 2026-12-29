'use client'

import { destroy, leave, reopen } from '@/app/party/actions'
import { useMessages } from '@/components/Lang'
import { Submit } from '@/components/Submit'

const summary = 'min-h-11 cursor-pointer content-center font-semibold underline'

/** Leaving, and what only the host can do. */
export function TeamControls({ code, host, started }: { code: string; host: boolean; started: boolean }) {
  const all = useMessages()
  const m = all.party
  return (
    <div className="space-y-3">
      {host && started && <form action={reopen.bind(null, code)}><Submit className="border-2 border-ink">{m.reopen}</Submit></form>}
      <details>
        <summary className={summary}>{m.leave}</summary>
        <form action={leave.bind(null, code)} className="space-y-3 pt-2">
          <p>{m.leaveLine}</p>
          <Submit className="bg-ink text-paper">{m.leaveNow}</Submit>
        </form>
      </details>
      {host && (
        <details>
          <summary className={summary}>{m.destroy}</summary>
          <form action={destroy.bind(null, code)} className="space-y-3 pt-2">
            <p>{m.destroyLine}</p>
            <Submit className="bg-ink text-paper">{m.destroyNow}</Submit>
          </form>
        </details>
      )}
      <p><a className="inline-flex min-h-11 items-center font-semibold underline" href="/party">{m.mine}</a></p>
      <p><a className="inline-flex min-h-11 items-center underline" href="/privacy">{all.home.privacy}</a></p>
    </div>
  )
}
