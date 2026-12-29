import { APP_NAME } from '@/lib/config'

export const W = 1080
export const H = 1920
/** Instagram and TikTok cover the top and bottom of a video with their own buttons. Keep content between these. */
export const TOP = 250
export const BOTTOM = 1560
export const MARGIN = 80

export const COLORS = {
  paper: '#f5f1e6',
  ink: '#15130f',
  cobalt: '#1d35e0',
  sun: '#ffd21f',
  pine: '#0b5c46',
  pink: '#ff7aa8',
  sky: '#8fd3ff',
  berry: '#8a1246',
} as const

export type Ctx = CanvasRenderingContext2D

/** Something to tap on a slide, in canvas pixels. Items with the same `pick` light up together. */
export type Detail = { x: number; y: number; w: number; h: number; text: string; pick: number }

export type Slide = {
  id: string
  /** Short name for the slide picker. */
  title: string
  /** What the slide says, for screen readers. */
  alt: string
  /** Part of the automatic video. */
  highlight?: boolean
  details?: Detail[]
  /** Draws the whole slide. `t` is seconds since the slide appeared; everything must be settled by 2.5s. */
  draw: (ctx: Ctx, t: number, picked?: number) => void
}

export const SLIDE_SECONDS = 4

let family = 'sans-serif'

/** Canvas doesn't wait for web fonts, so load them before the first draw. */
export async function loadFonts() {
  family = getComputedStyle(document.documentElement).getPropertyValue('--font-barlow-condensed') || family
  await Promise.all([600, 900].map((w) => document.fonts.load(`${w} 100px ${family}`, 'Aãł')))
}

let logo: HTMLImageElement | undefined
export async function loadLogo() {
  const image = new Image()
  image.src = '/powered-by-strava.svg'
  await image.decode()
  logo = image
}

/**
 * Adds the credits Strava and Garmin ask for. Strava's rules: its logo never moves, stays apart from our name
 * and is never more prominent. Garmin's: readable in every image, and a footer is fine for combined data.
 */
export const withCredits = (slide: Slide, garmin: string | null): Slide => ({
  ...slide,
  draw(ctx, t, picked) {
    slide.draw(ctx, t, picked)
    const top = 130
    rect(ctx, 0, top, W, 220 - top, COLORS.paper)
    text(ctx, APP_NAME.toUpperCase(), MARGIN, top + 66, { size: 64, maxWidth: 520 })
    if (logo) ctx.drawImage(logo, W - MARGIN - 330, top + 29, 330, (330 * logo.height) / logo.width)
    else text(ctx, 'Powered by Strava', W - MARGIN, top + 60, { size: 44, weight: 600, align: 'right' })
    if (garmin) {
      // Right under the content: social apps cover what is lower.
      const width = Math.min(W - 2 * MARGIN, textWidth(ctx, garmin, 32) + 24)
      rect(ctx, MARGIN, BOTTOM + 14, width, 44, COLORS.paper)
      text(ctx, garmin, MARGIN + 12, BOTTOM + 46, { size: 32, weight: 600, maxWidth: width - 24 })
    }
  },
})

/** 0 to 1 with a fast start and soft landing. */
export const ease = (t: number, start = 0, length = 0.9) => {
  const x = Math.min(1, Math.max(0, (t - start) / length))
  return 1 - (1 - x) ** 4
}

type TextStyle = { size: number; weight?: 600 | 900; color?: string; align?: CanvasTextAlign; maxWidth?: number }

/** Draws one line, shrinking it to fit `maxWidth`. Returns the font size used. */
export function text(ctx: Ctx, value: string, x: number, y: number, style: TextStyle) {
  const { weight = 900, color = COLORS.ink, align = 'left', maxWidth = W - 2 * MARGIN } = style
  let { size } = style
  ctx.font = `${weight} ${size}px ${family}`
  const width = ctx.measureText(value).width
  if (width > maxWidth) {
    size = Math.floor((size * maxWidth) / width)
    ctx.font = `${weight} ${size}px ${family}`
  }
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(value, x, y)
  return size
}

/** Width of semi-bold text. */
export function textWidth(ctx: Ctx, value: string, size: number) {
  ctx.font = `600 ${size}px ${family}`
  return ctx.measureText(value).width
}

/** Small heading at the top of a slide. */
export const kicker = (ctx: Ctx, value: string, color: string = COLORS.ink) =>
  text(ctx, value.toUpperCase(), MARGIN, TOP + 90, { size: 96, weight: 600, color })

export function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, alpha = 1) {
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h)
  ctx.globalAlpha = 1
}

export function background(ctx: Ctx, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(0, 0, W, H)
}

/** Finish-line strip that rolls sideways. */
export function finishLine(ctx: Ctx, y: number, t: number, color: string = COLORS.ink) {
  const s = 60
  const shift = (t * 40) % (2 * s)
  ctx.fillStyle = color
  for (let row = 0; row < 2; row++) {
    for (let x = -2 * s + (row * s) - shift; x < W + s; x += 2 * s) ctx.fillRect(x + 2 * s, y + row * s, s, s)
  }
}

/** Race bib with punched corners. */
export function bib(ctx: Ctx, x: number, y: number, w: number, number: string, name: string, color: string = COLORS.cobalt) {
  const h = w * 0.72
  ctx.fillStyle = '#fff'
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = color
  ctx.fillRect(x, y, w, h * 0.2)
  ctx.fillStyle = COLORS.ink
  for (const [cx, cy] of [[0.06, 0.1], [0.94, 0.1], [0.06, 0.92], [0.94, 0.92]]) {
    ctx.beginPath()
    ctx.arc(x + w * cx, y + h * cy, w * 0.016, 0, Math.PI * 2)
    ctx.fill()
  }
  text(ctx, number, x + w / 2, y + h * 0.72, { size: h * 0.58, align: 'center', maxWidth: w * 0.8 })
  text(ctx, name.toUpperCase(), x + w / 2, y + h * 0.92, { size: h * 0.15, weight: 600, align: 'center', maxWidth: w * 0.76 })
}
