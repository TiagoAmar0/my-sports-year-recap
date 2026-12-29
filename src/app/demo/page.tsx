'use client'

import { useEffect, useMemo, useRef } from 'react'
import { ExportPanel } from '@/components/ExportPanel'
import { useMessages } from '@/components/Lang'
import { COLORS, H, MARGIN, SLIDE_SECONDS, W, background, bib, ease, finishLine, loadFonts, text, type Slide } from '@/lib/recap/canvas'
import { RECAP_YEAR } from '@/lib/config'
import type { messages } from '@/lib/i18n'

// Stand-in slides for checking video export on real phones. The real ones replace them.
const demoSlides = (m: (typeof messages)['en']['demo']): Slide[] => [
  {
    id: 'start',
    alt: `${m.intro.join(' ')} ${RECAP_YEAR}`,
    draw(ctx, t) {
      background(ctx, COLORS.cobalt)
      finishLine(ctx, 270, t, COLORS.paper)
      text(ctx, m.intro[0], MARGIN, 700, { size: 330, color: COLORS.paper })
      text(ctx, m.intro[1], MARGIN, 960, { size: 330, color: COLORS.paper })
      bib(ctx, W / 2 - 330, 1040 + (1 - ease(t)) * 700, 660, String(RECAP_YEAR), 'João Conceição', COLORS.pine)
    },
  },
  {
    id: 'hours',
    alt: `${m.moving} 312 ${m.hours}`,
    draw(ctx, t) {
      background(ctx, COLORS.sun)
      text(ctx, m.moving, MARGIN, 420, { size: 100, weight: 600 })
      text(ctx, String(Math.round(312 * ease(t))), MARGIN - 10, 1080, { size: 760 })
      text(ctx, m.hours, MARGIN, 1330, { size: 300 })
      finishLine(ctx, 1440, t)
    },
  },
]

export default function Demo() {
  const m = useMessages().demo
  const slides = useMemo(() => demoSlides(m), [m])
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    loadFonts().then(() => {
      let begin: number | undefined
      const tick = (now: number) => {
        begin ??= now // not performance.now(): the first frame's timestamp can be earlier
        const t = still ? SLIDE_SECONDS : (now - begin) / 1000
        slides[Math.floor(t / SLIDE_SECONDS) % slides.length].draw(ctx, still ? SLIDE_SECONDS : t % SLIDE_SECONDS)
        if (!still) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [slides])

  return (
    <main className="mx-auto max-w-md space-y-5 p-5">
      <h1 className="font-display text-5xl font-black uppercase">{m.title}</h1>
      <canvas ref={canvas} width={W} height={H} role="img" aria-label={slides.map((s) => s.alt).join('. ')} className="mx-auto max-h-[60dvh] border-2 border-ink" />
      <ExportPanel slides={slides} />
    </main>
  )
}
