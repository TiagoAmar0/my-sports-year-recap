'use client'

import { useEffect, useRef, useState } from 'react'
import { useMessages } from '@/components/Lang'
import type { Units } from '@/lib/i18n'
import { H, W, type Slide } from '@/lib/recap/canvas'
import { loadAssets } from '@/lib/recap/map'

/** Longer than in the video, because here people read and tap. */
const SECONDS = 7
const HOLD_MS = 300

const control = 'flex size-12 cursor-pointer items-center justify-center text-paper focus-visible:outline-sun active:bg-paper/20'
const icon = (path: string) => (
  <svg viewBox="0 0 24 24" className="size-7 fill-current" aria-hidden="true"><path d={path} /></svg>
)

type Props = { slides: Slide[]; units: Units; onUnits: (units: Units) => void; onEnd: () => void }

export function RecapPlayer({ slides, units, onUnits, onEnd }: Props) {
  const m = useMessages().player
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [picked, setPicked] = useState<number>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const elapsed = useRef(0)
  const pressed = useRef(0)
  const held = useRef(0)
  const slide = slides[index]
  const detail = picked === undefined ? undefined : slide.details?.[picked]

  function go(to: number) {
    if (to >= slides.length) return onEnd()
    elapsed.current = 0
    setPicked(undefined)
    setIndex(Math.max(0, to))
  }

  // The animation loop reads the latest values from here, so it never has to restart.
  const live = useRef({ slide, detail, paused, next: () => {} })
  useEffect(() => {
    live.current = { slide, detail, paused, next: () => go(index + 1) }
  })

  useEffect(() => {
    const ctx = canvas.current!.getContext('2d', { alpha: false })!
    // No movement and no auto-advance for people who ask for less motion.
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let last: number | undefined
    let stopped = false
    const tick = (now: number) => {
      const { slide, detail, paused, next } = live.current
      if (!paused && !detail && !pressed.current && !still) elapsed.current += Math.min(0.1, (now - (last ?? now)) / 1000)
      last = now
      slide.draw(ctx, still ? SECONDS : elapsed.current, detail?.pick)
      if (bar.current) bar.current.style.transform = `scaleX(${still ? 1 : elapsed.current / SECONDS})`
      if (elapsed.current >= SECONDS) next()
      if (!stopped) frame = requestAnimationFrame(tick)
    }
    loadAssets().then(() => { if (!stopped) frame = requestAnimationFrame(tick) })
    return () => { stopped = true; cancelAnimationFrame(frame) }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(index + 1)
      if (e.key === 'ArrowLeft') go(index - 1)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  /** Tap to move, hold to pause. The toolbar has the same controls for keyboards and screen readers. */
  const zone = (to: number, className: string) => (
    <button tabIndex={-1} aria-hidden="true" className={`absolute inset-y-0 cursor-pointer ${className}`}
      onPointerDown={(e) => { pressed.current = e.timeStamp }}
      onPointerUp={(e) => {
        held.current = e.timeStamp - pressed.current
        pressed.current = 0
      }}
      onPointerCancel={() => { pressed.current = 0 }}
      onPointerLeave={() => { pressed.current = 0 }}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (held.current > HOLD_MS) return
        if (detail) setPicked(undefined)
        else go(to)
      }} />
  )

  return (
    <main className="fixed inset-0 flex touch-manipulation flex-col items-center justify-center gap-1 overflow-hidden bg-ink text-paper select-none [-webkit-touch-callout:none]">
      <div className="flex w-full max-w-lg gap-1 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1" aria-hidden="true">
        {slides.map((s, i) => (
          <div key={s.id} className="h-1 flex-1 bg-paper/30">
            {i <= index && <div ref={i === index ? bar : undefined} className="h-full origin-left bg-paper" style={i === index ? { transform: 'scaleX(0)' } : undefined} />}
          </div>
        ))}
      </div>

      <div className="relative" style={{ aspectRatio: `${W} / ${H}`, width: `min(100vw, calc((100dvh - 7rem - env(safe-area-inset-bottom)) * ${W / H}))` }}>
        <canvas ref={canvas} width={W} height={H} aria-hidden="true" className="size-full" />
        {zone(index - 1, 'left-0 w-1/3')}
        {zone(index + 1, 'right-0 w-2/3')}
        {slide.details?.map((d, i) => (
          <button key={i} aria-label={d.text} aria-pressed={picked === i} onClick={() => setPicked(picked === i ? undefined : i)}
            className="absolute cursor-pointer focus-visible:outline-sun"
            style={{ left: `${(d.x / W) * 100}%`, top: `${(d.y / H) * 100}%`, width: `${(d.w / W) * 100}%`, height: `${(d.h / H) * 100}%` }} />
        ))}
        {detail && <p role="status" className="pointer-events-none absolute inset-x-3 bottom-3 border-2 border-ink bg-paper p-3 text-lg text-ink">{detail.text}</p>}
      </div>

      <p className="sr-only" aria-live="polite">{`${m.slideOf(index + 1, slides.length)}. ${slide.alt}`}</p>
      <div className="flex w-full max-w-lg items-center px-2 pb-[env(safe-area-inset-bottom)]">
        <button className={control} aria-label={m.previous} onClick={() => go(index - 1)}>{icon('M16 4v16L5 12z')}</button>
        <button className={control} aria-label={paused ? m.play : m.pause} onClick={() => { setPaused(!paused); setPicked(undefined) }}>
          {icon(paused ? 'M6 4v16l14-8z' : 'M6 4h4v16H6zM14 4h4v16h-4z')}
        </button>
        <button className={control} aria-label={m.next} onClick={() => go(index + 1)}>{icon('M8 4v16l11-8z')}</button>
        <button className={`${control} ml-auto font-display text-xl font-semibold`} aria-label={`${m.units} ${units}`} onClick={() => onUnits(units === 'km' ? 'mi' : 'km')}>{units}</button>
        <button className="min-h-12 cursor-pointer px-3 font-display text-xl font-semibold uppercase focus-visible:outline-sun active:bg-paper/20" onClick={onEnd}>{m.skip}</button>
      </div>
    </main>
  )
}
