'use client'

import { useEffect, useRef, useState } from 'react'
import { useMessages } from '@/components/Lang'
import type { Slide } from '@/lib/recap/canvas'
import { canMakeVideo, makeImages, makeVideo } from '@/lib/video/export'

type Kind = 'video' | 'images'
type State =
  | { step: 'idle'; failed?: boolean }
  | { step: 'working'; kind: Kind; progress: number }
  | { step: 'done'; kind: Kind; files: File[]; urls: string[] }

const button = 'min-h-14 w-full cursor-pointer px-6 font-display text-2xl font-black uppercase active:translate-y-0.5'

export function ExportPanel({ slides }: { slides: Slide[] }) {
  const m = useMessages().export
  const [state, setState] = useState<State>({ step: 'idle' })
  const [video, setVideo] = useState<boolean>()
  const [offerImages, setOfferImages] = useState(false)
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
      const files = kind === 'video' ? [await makeVideo(slides, onProgress, signal)] : await makeImages(slides, onProgress, signal)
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
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {state.failed && <p role="alert" className="border-2 border-ink bg-sun p-3 text-lg">{m.failed}</p>}
      {video === false && <p className="text-lg">{m.unsupported}</p>}
      {video !== false && (
        <button className={`${button} bg-ink text-paper disabled:opacity-50`} disabled={!video} onClick={() => run('video')}>{m.make.video}</button>
      )}
      {/* Some phones say they can encode video and then fail. */}
      {(video === false || offerImages) && (
        <button className={`${button} border-2 border-ink`} onClick={() => run('images')}>{m.make.images}</button>
      )}
    </div>
  )
}
