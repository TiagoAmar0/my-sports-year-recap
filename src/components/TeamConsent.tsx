import { Submit } from '@/components/Submit'
import type { messages } from '@/lib/i18n'

type Props = { m: (typeof messages)['en']['party']; action: () => Promise<void>; label: string }

/** What the others will see, right above the button that agrees to it. */
export const TeamConsent = ({ m, action, label }: Props) => (
  <section className="space-y-3">
    <h3 className="font-display text-2xl font-black uppercase">{m.sharedTitle}</h3>
    <ul className="space-y-3">
      {m.shared.map((line) => <li key={line} className="border-t-2 border-ink pt-3">{line}</li>)}
    </ul>
    <form action={action}><Submit className="bg-cobalt text-white">{label}</Submit></form>
  </section>
)
