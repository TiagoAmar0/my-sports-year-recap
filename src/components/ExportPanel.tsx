'use client'

import { useEffect, useRef, useState } from 'react'
import { useMessages } from '@/components/Lang'
import { SLIDE_SECONDS, type Slide } from '@/lib/recap/canvas'
import { canMakeVideo, makeImages, makeVideo } from '@/lib/video/export'

type Kind = 'video' | 'images'
type State =
  | { step: 'idle'; failed?: boolean }
  | { step: 'working'; kind: Kind; progress: number }
  | { step: 'done'; kind: Kind; files: File[]; urls: string[] }

/** One minute of video. */
const MAX_SLIDES = 60 / SLIDE_SECONDS

export const button = 'min-h-14 w-full cursor-pointer px-6 font-display text-2xl font-black uppercase active:translate-y-0.5'

export function ExportPanel({ slides }: { slides: Slide[] }) {
  const m = useMessages().export
  const [state, setState] = useState<State>({ step: 'idle' })
  const [video, setVideo] = useState<boolean>()
  const [offerImages, setOfferImages] = useState(false)
  /** Null: the automatic highlight. */
  const [picked, setPicked] = useState<string[] | null>(null)
  const chosen = slides.filter((s) => (picked ? picked.includes(s.id) : s.highlight))
  // When they don't all fit, the best ones go first.
  const startWith = () => slides.toSorted((a, b) => Number(!!b.highlight) - Number(!!a.highlight)).slice(0, MAX_SLIDES).map((s) => s.id)
  const abort = useRef<AbortController>(null)

  useEffect(() => {
    canMakeVideo().then(setVideo)
    return () => abort.current?.abort()
  }, [])

  const urls = state.step === 'done' ? state.urls : undefined
  useEffect(() => () => urls?.forEach((url) => URL.revokeObjectURL(url)), [urls])

  async function run(kind: Kind) {
    abort.current = new AbortController()
    const { signal } = abort.current
    const onProgress = (progress: number) => setState({ step: 'working', kind, progress })
    onProgress(0)
    try {
      const files = kind === 'video' ? [await makeVideo(chosen, onProgress, signal)] : await makeImages(chosen, onProgress, signal)
      setState({ step: 'done', kind, files, urls: files.map((f) => URL.createObjectURL(f)) })
    } catch (error) {
      console.error(error)
      setState({ step: 'idle', failed: !signal.aborted })
      if (!signal.aborted) setOfferImages(true)
    }
  }

  if (state.step === 'working') {
    const percent = Math.round(state.progress * 100)
    return (
      <div className="space-y-3">
        <p id="export-label" className="text-lg">{m.working[state.kind]}</p>
        <div role="progressbar" aria-labelledby="export-label" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-6 border-2 border-ink">
          <div className="h-full origin-left bg-cobalt" style={{ transform: `scaleX(${state.progress})` }} />
        </div>
        <button className={`${button} border-2 border-ink`} onClick={() => abort.current?.abort()}>{m.cancel}</button>
      </div>
    )
  }

  if (state.step === 'done') {
    const { kind, files, urls } = state
    return (
      <div className="space-y-3">
        {kind === 'video' && <video src={urls[0]} controls playsInline muted loop className="mx-auto max-h-[55dvh] border-2 border-ink" />}
        {navigator.canShare?.({ files }) && (
          // A cancelled share sheet rejects too, so there is nothing to report.
          <button className={`${button} bg-cobalt text-white`} onClick={() => navigator.share({ files }).catch(() => {})}>{m.share}</button>
        )}
        {files.map((file, i) => (
          <a key={file.name} href={urls[i]} download={file.name} className={`${button} flex items-center justify-center border-2 border-ink`}>
            {kind === 'video' ? m.saveVideo : m.saveImage(i + 1)}
          </a>
        ))}
        <button className={`${button} underline`} onClick={() => setState({ step: 'idle' })}>{m.choose}</button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {state.failed && <p role="alert" className="border-2 border-ink bg-sun p-3 text-lg">{m.failed}</p>}
      {video === false && <p className="text-lg">{m.unsupported}</p>}
      <p className="text-lg" aria-live="polite">
        {picked ? m.chosen(chosen.length, chosen.length * SLIDE_SECONDS, MAX_SLIDES) : m.auto(chosen.length * SLIDE_SECONDS)}
      </p>
      {picked && (
        <ul className="border-2 border-ink">
          {slides.map(({ id, title }) => {
            const on = picked.includes(id)
            return (
              <li key={id} className="not-last:border-b-2 not-last:border-ink">
                <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 text-lg has-disabled:opacity-50">
                  <input type="checkbox" className="size-6 shrink-0 accent-cobalt" checked={on} disabled={!on && picked.length >= MAX_SLIDES}
                    onChange={() => setPicked(on ? picked.filter((p) => p !== id) : [...picked, id])} />
                  {title}
                </label>
              </li>
            )
          })}
        </ul>
      )}
      {video !== false && (
        <button className={`${button} bg-ink text-paper disabled:opacity-50`} disabled={!video || !chosen.length} onClick={() => run('video')}>{m.make.video}</button>
      )}
      {/* Some phones say they can encode video and then fail. */}
      {(video === false || offerImages) && (
        <button className={`${button} border-2 border-ink disabled:opacity-50`} disabled={!chosen.length} onClick={() => run('images')}>{m.make.images}</button>
      )}
      <button className={`${button} border-2 border-ink`} onClick={() => setPicked(picked ? null : startWith())}>
        {picked ? m.automatic : m.choose}
      </button>
    </div>
  )
}
