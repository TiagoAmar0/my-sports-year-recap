'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { remove, start } from '@/app/party/actions'
import { button } from '@/components/button'
import { Credits } from '@/components/Credits'
import { InviteButton } from '@/components/InviteButton'
import { useMessages } from '@/components/Lang'
import { Submit } from '@/components/Submit'
import { TeamControls } from '@/components/TeamControls'
import type { Party } from '@/lib/server/party'

export function Lobby({ party }: { party: Party }) {
  const m = useMessages().party
  const router = useRouter()
  const [live, setLive] = useState(party)
  const [offline, setOffline] = useState(false)
  const [importing, setImporting] = useState(false)
  const api = `/api/party/${party.code}`

  const check = useCallback(async () => {
    try {
      const response = await fetch(api)
      setOffline(false)
      const next: Party | null = response.ok ? await response.json() : null
      if (next) setLive(next)
      // Started, removed or deleted: the page knows what to show instead.
      if (next?.started || response.status === 404) router.refresh()
    } catch {
      setOffline(true)
    }
  }, [api, router])

  // `party` changes after every action, so its result shows at once.
  useEffect(() => {
    check()
    const timer = setInterval(() => document.hidden || check(), 2500)
    return () => clearInterval(timer)
  }, [check, party])

  const readMine = useCallback(async () => {
    setImporting(true)
    await fetch(`${api}/import`, { method: 'POST' }).catch(() => {})
    setImporting(false)
    check()
  }, [api, check])
  const mine = live.members.find((x) => x.bib === live.me)
  const [needed] = useState(mine?.state !== 'ready')
  useEffect(() => { if (needed) readMine() }, [needed, readMine])

  const host = live.me === live.host
  const ready = live.members.filter((x) => x.state === 'ready').length
  return (
    <main className="mx-auto max-w-lg">
      <header className="bg-cobalt text-paper">
        <h1 className="px-5 pt-6 font-display text-5xl leading-none font-black uppercase">{m.lobby}</h1>
        <div className="m-5 bg-white px-4 pt-3 pb-4 text-center text-ink">
          <p className="text-lg font-semibold">{m.code}</p>
          <p className="font-display text-[clamp(3rem,20vw,7rem)] leading-[0.9] font-black tracking-wide">{live.code}</p>
        </div>
        <div className="finish-line h-12" aria-hidden="true" />
      </header>
      <div className="space-y-5 p-5">
        <InviteButton path={`/party/${live.code}`} label={m.share} text={m.shareText} className="bg-ink text-paper" />
        {offline && <p role="alert" className="border-2 border-ink bg-sun p-3 text-lg">{m.offline}</p>}
        <ul className="grid grid-cols-2 gap-3" aria-live="polite">
          {live.members.map((x) => (
            <li key={x.bib} className="flex flex-col border-2 border-ink bg-white p-3">
              <p className="flex min-h-5 justify-between gap-2 text-sm font-semibold">
                <span>{x.bib === live.host && m.host}</span>
                <span>{x.bib === live.me && m.you}</span>
              </p>
              <p className="text-center font-display text-7xl leading-none font-black">{x.bib}</p>
              <p className="text-center font-display text-2xl leading-none wrap-break-word font-black uppercase">{x.name}</p>
              <p className={`mt-1 px-1 text-center font-semibold ${x.state === 'ready' ? 'bg-sun' : ''}`}>{m.states[x.bib === live.me && importing ? 'importing' : x.state]}</p>
              {host && x.bib !== live.me && (
                <form action={remove.bind(null, live.code, x.bib)} className="mt-auto">
                  <button className="min-h-11 w-full cursor-pointer underline" aria-label={m.remove(x.name)}>{m.removeShort}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {mine?.state === 'failed' && !importing && <button type="button" onClick={readMine} className={`${button} border-2 border-ink`}>{m.retry}</button>}
        {host ? (
          <form action={start.bind(null, live.code)} className="space-y-2">
            {ready < live.members.length && ready > 1 && <p>{m.someNotReady}</p>}
            {ready < 2 && <p>{m.needTwo}</p>}
            <Submit disabled={ready < 2} className="bg-cobalt text-white">{m.start}</Submit>
          </form>
        ) : <p className="text-lg font-semibold">{m.waiting}</p>}
        <TeamControls code={live.code} host={host} started={false} />
        <Credits />
      </div>
    </main>
  )
}
