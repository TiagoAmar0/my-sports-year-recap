'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { button } from '@/components/button'
import { useMessages } from '@/components/Lang'
import { TeamControls } from '@/components/TeamControls'
import { Waiting } from '@/components/Waiting'

/** Every phone asks for the recap. The first request builds it and the others wait for it. */
export function BuildTeamRecap({ code, host }: { code: string; host: boolean }) {
  const m = useMessages().party
  const router = useRouter()
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let gone = false
    async function ask() {
      const status = await fetch(`/api/party/${code}/recap`, { method: 'POST' }).then((r) => r.status, () => 202) // no connection: ask again
      if (gone) return
      if (status === 202) timer = setTimeout(ask, 2500)
      else if (status === 200 || status === 404) router.refresh() // 404: reopened, or no longer a member
      else setFailed(true)
    }
    ask()
    return () => { gone = true; clearTimeout(timer) }
  }, [attempt, code, router])

  if (!failed) return <Waiting title={m.building} line={m.buildingLine} />
  return (
    <main className="mx-auto max-w-md space-y-5 p-5">
      <h1 className="font-display text-5xl font-black uppercase">{m.title}</h1>
      <p role="alert" className="border-2 border-ink bg-sun p-3 text-lg">{m.failed}</p>
      <button type="button" className={`${button} bg-ink text-paper`} onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>{m.again}</button>
      <TeamControls code={code} host={host} started />
    </main>
  )
}
