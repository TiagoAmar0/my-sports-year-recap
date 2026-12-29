'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { ExportPanel, button } from '@/components/ExportPanel'
import { useLang, useMessages } from '@/components/Lang'
import { RecapPlayer } from '@/components/RecapPlayer'
import type { Units } from '@/lib/i18n'
import { individualSlides } from '@/lib/recap/individual'
import { partySlides } from '@/lib/recap/party'
import type { Recap } from '@/lib/stats/individual'
import { forSharing, type PartyRecap } from '@/lib/stats/party'

type Props = ({ recap: Recap; party?: undefined } | { party: PartyRecap; recap?: undefined }) & { children?: ReactNode }

/** Plays a recap, then offers it as a video. */
export function RecapView({ recap, party, children }: Props) {
  const m = useMessages().player
  const lang = useLang()
  const [units, setUnits] = useState<Units>('km')
  const [ended, setEnded] = useState(false)
  const slides = useMemo(() => (party ? partySlides(party, lang, units) : individualSlides(recap, lang, units)), [recap, party, lang, units])
  const shareable = useMemo(() => (party ? partySlides(forSharing(party), lang, units) : slides), [party, slides, lang, units])

  if (!ended) return <RecapPlayer slides={slides} units={units} onUnits={setUnits} onEnd={() => setEnded(true)} />
  return (
    <main className="mx-auto max-w-md space-y-5 p-5">
      <h1 className="font-display text-5xl font-black uppercase">{m.makeTitle}</h1>
      <ExportPanel slides={shareable} />
      <button className={`${button} underline`} onClick={() => setEnded(false)}>{m.replay}</button>
      {children}
    </main>
  )
}
