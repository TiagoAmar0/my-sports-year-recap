'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { button } from '@/components/button'
import { ExportPanel } from '@/components/ExportPanel'
import { Credits } from '@/components/Credits'
import { useLang, useMessages } from '@/components/Lang'
import { RecapPlayer } from '@/components/RecapPlayer'
import { garminCredit, type Units } from '@/lib/i18n'
import { withCredits, type Slide } from '@/lib/recap/canvas'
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
  const [slides, shareable] = useMemo(() => {
    const credit = garminCredit((party ?? recap).garmin, lang)
    const credited = (list: Slide[]) => list.map((s) => withCredits(s, credit))
    if (!party) return Array<Slide[]>(2).fill(credited(individualSlides(recap, lang, units)))
    return [credited(partySlides(party, lang, units)), credited(partySlides(forSharing(party), lang, units))]
  }, [recap, party, lang, units])

  if (!ended) return <RecapPlayer slides={slides} units={units} onUnits={setUnits} onEnd={() => setEnded(true)} />
  return (
    <main className="mx-auto max-w-md space-y-5 p-5">
      <h1 className="font-display text-5xl font-black uppercase">{m.makeTitle}</h1>
      <ExportPanel slides={shareable} />
      <button className={`${button} underline`} onClick={() => setEnded(false)}>{m.replay}</button>
      {children}
      <Credits />
    </main>
  )
}
