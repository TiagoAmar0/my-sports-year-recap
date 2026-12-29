import { geoNaturalEarth1, geoOrthographic, geoPath, type GeoContext, type GeoPermissibleObjects, type GeoProjection } from 'd3-geo'
import type { Point } from '@/lib/stats/places'
import { COLORS, H, W, ease, loadFonts, loadLogo, type Ctx } from './canvas'

let land: GeoPermissibleObjects | undefined

/** Everything a slide needs before its first draw. Without the map the slides still work, just without land. Without the logo they say it in text. */
export async function loadAssets() {
  const loadLand = async () => {
    if (land) return
    const [topology, { feature }] = await Promise.all([import('world-atlas/land-50m.json'), import('topojson-client')])
    const world = topology.default as unknown as Parameters<typeof feature>[0]
    land = feature(world, world.objects.land)
  }
  await Promise.all([loadFonts(), loadLand().catch(console.error), loadLogo().catch(console.error)])
}

function trace(projection: GeoProjection) {
  const path = new Path2D()
  if (land) geoPath(projection, path as unknown as GeoContext)(land) // only draws; never calls beginPath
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

/** Flat world across the full width, with its middle at `y`. */
export function worldMap(y: number) {
  const projection = geoNaturalEarth1().fitWidth(W * 1.06, { type: 'Sphere' })
  const [tx] = projection.translate()
  projection.translate([tx - W * 0.03, y])
  let path: Path2D | undefined
  return {
    at: ([lat, lng]: Point) => projection([lng, lat])!,
    draw(ctx: Ctx) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, W, projection([0, -57])![1]) // leaves room below by dropping Antarctica
      ctx.clip()
      ctx.fillStyle = COLORS.paper
      ctx.fill((path ??= trace(projection)))
      ctx.restore()
    },
  }
}

/** Globe turned to one place, zooming in from space. The outline is built once and only scaled, so it stays smooth on phones. */
export function globe([lat, lng]: Point) {
  const base = 1000
  let path: Path2D | undefined
  return (ctx: Ctx, y: number, t: number) => {
    path ??= trace(geoOrthographic().rotate([-lng, -lat]).scale(base).translate([0, 0]).clipAngle(90).precision(0.2))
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

