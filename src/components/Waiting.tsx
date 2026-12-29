import type { ReactNode } from 'react'

export const Waiting = ({ title, line, children }: { title: string; line: string; children?: ReactNode }) => (
  <main role="status" className="flex min-h-dvh flex-col justify-center gap-4 bg-cobalt p-5 text-paper">
    <h1 className="max-w-md font-display text-6xl leading-none font-black uppercase">{title}</h1>
    <p className="text-lg">{line}</p>
    <div className="finish-line h-12 animate-roll motion-reduce:animate-none" aria-hidden="true" />
    {children}
  </main>
)
