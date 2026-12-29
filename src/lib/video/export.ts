import { BufferTarget, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeVideo } from 'mediabunny'
import { H, SLIDE_SECONDS, W, type Slide } from '@/lib/recap/canvas'
import { loadAssets } from '@/lib/recap/map'

const FPS = 30

export const canMakeVideo = () =>
  canEncodeVideo('avc', { width: W, height: H, quality: QUALITY_HIGH, frameRate: FPS }).catch(() => false)

function newCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  return { canvas, ctx: canvas.getContext('2d', { alpha: false })! }
}

async function encode(slides: Slide[], onProgress: (share: number) => void, signal: AbortSignal) {
  const { canvas, ctx } = newCanvas()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
  const source = new CanvasSource(canvas, { codec: 'avc', quality: QUALITY_HIGH })
  output.addVideoTrack(source, { frameRate: FPS })
  try {
    await output.start()
    const perSlide = SLIDE_SECONDS * FPS
    const total = slides.length * perSlide
    for (let i = 0; i < total; i++) {
      signal.throwIfAborted()
      slides[Math.floor(i / perSlide)].draw(ctx, (i % perSlide) / FPS)
      await source.add(i / FPS, 1 / FPS)
      if (i % 10 === 0) {
        onProgress(i / total)
        await new Promise((r) => setTimeout(r)) // let the page repaint
      }
    }
    await output.finalize()
  } catch (error) {
    await output.cancel().catch(() => {})
    throw error
  }
  return new File([output.target.buffer!], 'my-sports-year.mp4', { type: 'video/mp4' })
}

const untilVisible = () =>
  new Promise<void>((resolve) => {
    if (!document.hidden) return resolve()
    document.addEventListener('visibilitychange', () => resolve(), { once: true })
  })

/** Makes the MP4 on this device. Phones stop encoding when locked, so an interrupted export starts again. */
export async function makeVideo(slides: Slide[], onProgress: (share: number) => void, signal: AbortSignal): Promise<File> {
  await loadAssets()
  for (let attempt = 1; ; attempt++) {
    const lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
    let interrupted = false
    const onHide = () => { interrupted ||= document.hidden }
    document.addEventListener('visibilitychange', onHide)
    try {
      return await encode(slides, onProgress, signal)
    } catch (error) {
      if (signal.aborted || !interrupted || attempt === 3) throw error
      await untilVisible()
    } finally {
      document.removeEventListener('visibilitychange', onHide)
      await lock?.release().catch(() => {})
    }
  }
}

/** For phones that can't encode video: every slide in its settled state. */
export async function makeImages(slides: Slide[], onProgress: (share: number) => void, signal: AbortSignal): Promise<File[]> {
  await loadAssets()
  const { canvas, ctx } = newCanvas()
  const files: File[] = []
  for (const slide of slides) {
    slide.draw(ctx, SLIDE_SECONDS)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
    if (blob) files.push(new File([blob], `my-sports-year-${slide.id}.png`, { type: 'image/png' }))
    signal.throwIfAborted()
    onProgress(files.length / slides.length)
  }
  return files
}
