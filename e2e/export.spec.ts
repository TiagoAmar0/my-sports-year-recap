import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { ALL_FORMATS, BufferSource, Input } from 'mediabunny'

test('exports a vertical H.264 MP4', async ({ page }, info) => {
  const errors: Error[] = []
  page.on('pageerror', (e) => errors.push(e))
  await page.goto('/demo')
  const corner = () => page.evaluate(() => [...document.querySelector('canvas')!.getContext('2d')!.getImageData(5, 5, 1, 1).data])
  await expect.poll(corner).toEqual([29, 53, 224, 255])
  await page.getByRole('button', { name: 'Go to video' }).click()
  await page.getByRole('button', { name: 'Make video' }).click()
  const save = page.getByRole('link', { name: 'Save video' })
  await expect(save).toBeVisible({ timeout: 50_000 })
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()])
  const path = info.outputPath('recap.mp4')
  await download.saveAs(path)

  const input = new Input({ source: new BufferSource(await readFile(path)), formats: ALL_FORMATS })
  const track = (await input.getPrimaryVideoTrack())!
  expect(track.codec).toBe('avc')
  expect([track.displayWidth, track.displayHeight]).toEqual([1080, 1920])
  expect(await input.computeDuration()).toBeCloseTo(32, 1)

  // A valid file can still be blank, so look at a frame from each slide.
  const pixels = await page.locator('video').evaluate(async (video: HTMLVideoElement) => {
    const ctx = document.createElement('canvas').getContext('2d')!
    const seen: number[][] = []
    video.pause()
    for (const time of [2, 6]) {
      await new Promise((r) => { video.onseeked = r; video.currentTime = time })
      ctx.drawImage(video, 0, 0, 108, 192)
      seen.push([...ctx.getImageData(3, 3, 1, 1).data.slice(0, 3)])
    }
    return seen
  })
  expect(pixels[0][2]).toBeGreaterThan(180) // cobalt
  expect(pixels[1][0]).toBeGreaterThan(220) // sun
  expect(pixels[1][2]).toBeLessThan(80)
  expect(errors).toEqual([])
})

test('can be cancelled, and offers images when video is unsupported', async ({ page }) => {
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Go to video' }).click()
  await page.getByRole('button', { name: 'Make video' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: 'Make video' })).toBeVisible()
  await expect(page.locator('main [role=alert]')).toHaveCount(0)

  await page.addInitScript(() => { delete (window as { VideoEncoder?: unknown }).VideoEncoder })
  await page.reload()
  await page.getByRole('button', { name: 'Go to video' }).click()
  await page.getByRole('button', { name: 'Make images' }).click()
  await expect(page.getByRole('link', { name: /Save image/ })).toHaveCount(8)
})

test('starts again when the phone locks halfway', async ({ page }) => {
  await page.addInitScript(() => {
    const hide = (hidden: boolean) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    const encode = VideoEncoder.prototype.encode
    let frames = 0
    VideoEncoder.prototype.encode = function (...args) {
      if (++frames !== 20) return encode.apply(this, args)
      hide(true)
      setTimeout(() => { document.title = 'unlocked'; hide(false) }, 300)
      throw new Error('locked')
    }
  })
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Go to video' }).click()
  await page.getByRole('button', { name: 'Make video' }).click()
  await expect(page.getByRole('link', { name: 'Save video' })).toBeVisible({ timeout: 50_000 })
  await expect(page).toHaveTitle('unlocked')
})

test('offers images when making the video fails, and they can be cancelled', async ({ page }) => {
  await page.addInitScript(() => {
    VideoEncoder.prototype.encode = () => { throw new Error('broken encoder') }
    const toBlob = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (...args) { setTimeout(() => toBlob.apply(this, args), 500) }
  })
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Go to video' }).click()
  await page.getByRole('button', { name: 'Make video' }).click()
  await expect(page.locator('main [role=alert]')).toBeVisible()
  const images = page.getByRole('button', { name: 'Make images' })
  await images.click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(images).toBeVisible()
  await expect(page.getByRole('link', { name: /Save/ })).toHaveCount(0)
})
