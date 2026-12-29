import { geoNaturalEarth1, geoOrthographic, geoPath, type GeoContext, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo'
import type { GeometryCollection } from 'topojson-specification'
import { km, type Point } from '@/lib/stats/places'
import { COLORS, H, W, ease, loadFonts, loadLogo, type Ctx } from './canvas'

let land: GeoPermissibleObjects | undefined
/** Without Antarctica, which takes a lot of room on a flat map. */
let inhabited: GeoPermissibleObjects | undefined
let borders: GeoPermissibleObjects | undefined

/** Everything a slide needs before its first draw. Without the map the slides still work, just without land. Without the logo they say it in text. */
export async function loadAssets() {
  const loadLand = async () => {
    if (land) return
    const [topology, { feature, mesh }] = await Promise.all([import('world-atlas/countries-50m.json'), import('topojson-client')])
    const world = topology.default as unknown as Parameters<typeof feature>[0]
    land = feature(world, world.objects.land)
    const countries = feature(world, world.objects.countries as GeometryCollection)
    inhabited = { ...countries, features: countries.features.filter((c) => c.id !== '010') }
    borders = mesh(world, world.objects.countries as Parameters<typeof mesh>[1], (a, b) => a !== b)
  }
  await Promise.all([loadFonts(), loadLand().catch(console.error), loadLogo().catch(console.error)])
}

function trace(projection: GeoProjection, shape: GeoPermissibleObjects | undefined) {
  const path = new Path2D()
  if (shape) geoPath(projection, path as unknown as GeoContext)(shape) // only draws; never calls beginPath
  return path
}

export function pin(ctx: Ctx, x: number, y: number, size: number, color: string = COLORS.sun) {
  ctx.beginPath()
  ctx.arc(x, y, size, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = size * 0.4
  ctx.strokeStyle = COLORS.ink
  ctx.stroke()
}

export type Box = { x: number; y: number; w: number; h: number }
const overlaps = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Finds each label a free spot near its pin, closest first. Long names choose first, because they fit in fewer places. Null when there is none. */
export function placeLabels(pins: { x: number; y: number; w: number }[], h: number, area: Box): (Box | null)[] {
  const taken: Box[] = pins.map(({ x, y }) => ({ x: x - 24, y: y - 24, w: 48, h: 48 }))
  const place = ({ x, y, w }: (typeof pins)[number]) => {
    // Above and below, a wide label slides sideways to stay on the slide.
    const over = Math.max(area.x, Math.min(area.x + area.w - w, x - w / 2))
    for (const gap of [34, 100, 180, 270]) {
      const spots = [[x + gap, y - h / 2], [x - gap - w, y - h / 2], [over, y - gap - h], [over, y + gap],
        [x + gap, y - gap - h / 2], [x + gap, y + gap - h / 2], [x - gap - w, y - gap - h / 2], [x - gap - w, y + gap - h / 2]]
      for (const [left, top] of spots) {
        const box = { x: left, y: top, w, h }
        const inside = left >= area.x && top >= area.y && left + w <= area.x + area.w && top + h <= area.y + area.h
        if (!inside || taken.some((t) => overlaps(t, { x: left - 8, y: top - 8, w: w + 16, h: h + 16 }))) continue
        taken.push(box)
        return box
      }
    }
    return null
  }
  const boxes = new Map(pins.toSorted((a, b) => b.w - a.w).map((p) => [p, place(p)]))
  return pins.map((p) => boxes.get(p)!)
}

/** Where the pins go, and where their labels may. */
const REGION: Box = { x: 190, y: 520, w: 700, h: 880 }
export const LABELS: Box = { x: 30, y: 400, w: W - 60, h: 1150 }
/** Closer than this the coastline looks crude and a single trip says nothing. */
const NARROWEST_KM = 800

/** Points beyond this wait at the edge while the map shows the others. */
const EDGE: Box = { x: 60, y: 450, w: W - 120, h: 1050 }
const REGION_KM = 3000

/** One far trip would leave everything else tiny, so when at least half the places are near each other, those fill the map. */
function mainRegion(points: Point[]) {
  const groups = points.map((center) => points.filter((p) => km(center, p) <= REGION_KM))
  const biggest = groups.reduce((a, b) => (b.length > a.length ? b : a))
  return biggest.length > 1 && biggest.length >= points.length / 2 ? biggest : points
}

/** Turns the world so the region sits in the middle, even across the Pacific, and picks a zoom that fits it. */
export function frame(points: Point[]) {
  const region = mainRegion(points)
  const lngs = region.map((p) => p[1]).sort((a, b) => a - b)
  const gaps = lngs.map((lng, i) => (i + 1 < lngs.length ? lngs[i + 1] : lngs[0] + 360) - lng)
  const widest = gaps.indexOf(Math.max(...gaps))
  const middle = lngs[(widest + 1) % lngs.length] + (360 - gaps[widest]) / 2
  const projection = geoNaturalEarth1().rotate([-middle, 0]).fitWidth(W * 1.06, { type: 'Sphere' }).translate([0, 0])
  const world = projection.scale()
  const extent = (axis: 0 | 1) => {
    const values = region.map(([lat, lng]) => projection([lng, lat])![axis])
    return [Math.min(...values), Math.max(...values)]
  }
  const [[left, right], [top, bottom]] = [extent(0), extent(1)]
  const narrowest = (W * 6371) / world / NARROWEST_KM
  const zoom = Math.min(REGION.w / Math.max(right - left, 1e-6), REGION.h / Math.max(bottom - top, 1e-6), narrowest)
  // Drawn at the final size and shrunk for the start, so the outline is sharp where it stays longest.
  projection.scale(world * zoom)
  const [fx, fy] = [((left + right) / 2) * zoom, ((top + bottom) / 2) * zoom]
  const [cx, cy] = [REGION.x + REGION.w / 2, REGION.y + REGION.h / 2]
  /** `done` is how far along the zoom is, 0 to 1. */
  const camera = (done: number) => {
    const scale = zoom ** (done - 1)
    // Moves sideways in step with the zoom, so the target drifts to the middle instead of swinging past it.
    const pan = Math.abs(zoom - 1) < 0.01 ? done : (1 - 1 / (scale * zoom)) / (1 - 1 / zoom)
    return { scale, x: cx - fx * pan * scale, y: cy - fy * pan * scale }
  }
  /** Where the pins are on the slide. `off`: outside the view, so held at the edge, in the direction of the place. */
  const pins = (done: number) => {
    const { scale, x, y } = camera(done)
    return points.map(([lat, lng]) => {
      const [px, py] = projection([lng, lat])!
      const [dx, dy] = [px * scale + x - cx, py * scale + y - cy]
      const over = Math.max(Math.abs(dx) / (EDGE.w / 2), (dy < 0 ? -dy / (cy - EDGE.y) : dy / (EDGE.y + EDGE.h - cy)))
      const back = Math.max(1, over)
      return { x: cx + dx / back, y: cy + dy / back, off: over > 1, angle: Math.atan2(dy, dx) }
    })
  }
  return { projection, zoom, camera, pins }
}

/** The whole world, zooming in on where most of the points are. */
export function regionMap(points: Point[]) {
  const { projection, camera, pins } = frame(points)
  let paths: { land: Path2D; borders: Path2D } | undefined
  return {
    pins,
    draw(ctx: Ctx, done: number) {
      paths ??= { land: trace(projection, inhabited), borders: trace(projection, borders) }
      const { scale, x, y } = camera(done)
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(scale, scale)
      ctx.fillStyle = COLORS.paper
      ctx.fill(paths.land)
      ctx.lineWidth = 3 / scale
      ctx.strokeStyle = COLORS.cobalt
      ctx.globalAlpha = 0.45 * done
      ctx.stroke(paths.borders)
      ctx.restore()
    },
  }
}

/** Points at a place outside the view. */
export function arrow(ctx: Ctx, x: number, y: number, angle: number, color: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.moveTo(34, 0)
  ctx.lineTo(-20, -30)
  ctx.lineTo(-20, 30)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = 9
  ctx.strokeStyle = COLORS.ink
  ctx.stroke()
  ctx.restore()
}

/** Globe turned to one place, zooming in from space. The outline is built once and only scaled, so it stays smooth on phones. */
export function globe([lat, lng]: Point) {
  const base = 1000
  let path: Path2D | undefined
  return (ctx: Ctx, y: number, t: number) => {
    path ??= trace(geoOrthographic().rotate([-lng, -lat]).scale(base).translate([0, 0]).clipAngle(90).precision(0.2), land)
    const radius = 430 * 14 ** ease(t, 0.3, 2)
    ctx.save()
    ctx.translate(W / 2, y)
    ctx.beginPath()
    // Once the globe is bigger than the slide, a plain rectangle covers the same area.
    if (radius < 2 * H) ctx.arc(0, 0, radius, 0, Math.PI * 2)
    else ctx.rect(-W / 2, -y, W, H)
    ctx.fillStyle = COLORS.sky
    ctx.fill()
    ctx.scale(radius / base, radius / base)
    ctx.fillStyle = COLORS.paper
    ctx.fill(path)
    ctx.restore()
    pin(ctx, W / 2, y, 26)
  }
}

/** A route as plain line art: no streets and no scale. `share` is how much of it to draw. */
export function routeArt(ctx: Ctx, route: Point[], x: number, y: number, size: number, share: number) {
  const squash = Math.cos((route[0][0] * Math.PI) / 180)
  const points = route.map(([lat, lng]) => [lng * squash, -lat])
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])]
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const [w, h] = [Math.max(...xs) - left, Math.max(...ys) - top]
  const scale = size / Math.max(w, h, 1e-9)
  ctx.beginPath()
  points.slice(0, Math.max(2, Math.round(points.length * share))).forEach(([px, py], i) => {
    const at = [x + (size - w * scale) / 2 + (px - left) * scale, y + (size - h * scale) / 2 + (py - top) * scale] as const
    if (i) ctx.lineTo(...at)
    else ctx.moveTo(...at)
  })
  ctx.lineWidth = 14
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.strokeStyle = COLORS.cobalt
  ctx.stroke()
}

