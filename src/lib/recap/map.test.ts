import { expect, test } from 'vitest'
import type { Point } from '@/lib/stats/places'
import { LABELS, frame, placeLabels } from './map'

const TOKYO: Point = [35.68, 139.76]
const cases: Record<string, Point[]> = {
  'one place': [TOKYO],
  'the same place twice': [TOKYO, TOKYO],
  'eight close together': Array.from({ length: 8 }, (_, i): Point => [41 + (i % 3) * 0.6, -8 + i * 0.5]),
  'Tokyo and Chamonix': [TOKYO, [45.92, 6.87]],
  'New Zealand and Hawaii': [[-36.85, 174.76], [21.3, -157.86]],
  'all over the world': [TOKYO, [-33.9, 18.4], [40.7, -74], [-33.87, 151.2], [64.1, -21.9], [-54.8, -68.3], [21.3, -157.86], [1.35, 103.8]],
}

test.each(Object.entries(cases))('%s: every pin is on screen and no label covers another or a pin', (name, points) => {
  const { pins: at, zoom } = frame(points)
  expect(Number.isFinite(zoom)).toBe(true)
  for (const { x, y } of [...at(0), ...at(0.5), ...at(1)]) {
    expect(x).toBeGreaterThanOrEqual(59)
    expect(x).toBeLessThanOrEqual(1021)
    expect(y).toBeGreaterThanOrEqual(449)
    expect(y).toBeLessThanOrEqual(1501)
  }
  const pins = at(1).map((p) => [p.x, p.y])
  const boxes = placeLabels(pins.map(([x, y]) => ({ x, y, w: 300 })), 80, LABELS)
  const placed = boxes.filter((b) => b !== null)
  if (name !== 'the same place twice') expect(placed.length).toBeGreaterThanOrEqual(Math.min(points.length, 7))
  placed.forEach((a, i) => {
    expect(a.x >= LABELS.x && a.y >= LABELS.y && a.x + a.w <= LABELS.x + LABELS.w && a.y + a.h <= LABELS.y + LABELS.h).toBe(true)
    for (const b of placed.slice(i + 1)) expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false)
    for (const [x, y] of pins) expect(x > a.x && x < a.x + a.w && y > a.y && y < a.y + a.h).toBe(false)
  })
})

test('goes the short way across the Pacific', () => {
  const { pins, zoom } = frame(cases['New Zealand and Hawaii'])
  const [auckland, honolulu] = pins(1)
  expect(honolulu.x).toBeGreaterThan(auckland.x)
  expect(zoom).toBeGreaterThan(2)
})

test('one far trip doesn’t stop the zoom: it waits at the edge, on its own side', () => {
  const { pins, zoom } = frame([TOKYO, [45.92, 6.87], [39.57, 2.65], [28.29, -16.63]])
  expect(zoom).toBeGreaterThan(5)
  expect(pins(1).map((p) => p.off)).toEqual([true, false, false, false])
  expect(pins(1)[0].x).toBeGreaterThan(900)
  expect(pins(0).some((p) => p.off)).toBe(false) // everything shows on the first, whole-world view
  expect(frame([TOKYO, [45.92, 6.87]]).pins(1).some((p) => p.off)).toBe(false)
})

test('a long label near the side slides over instead of disappearing', () => {
  const [box] = placeLabels([{ x: 805, y: 900, w: 800 }], 80, LABELS)
  expect(box).toMatchObject({ x: LABELS.x + LABELS.w - 800, w: 800 })
})
