import { expect, test } from 'vitest'
import { fakeAthletes } from '@/lib/fixtures/athletes'
import { buildRecap } from '@/lib/stats/individual'
import { buildPartyRecap, forSharing } from '@/lib/stats/party'
import { placeName } from '@/lib/stats/placeName'
import { cleanActivities } from '@/lib/strava/clean'
import { H, W, type Slide } from './canvas'
import { individualSlides } from './individual'
import { partySlides } from './party'

const NOW = new Date('2027-01-05')
const members = fakeAthletes(2026).map((a, i) => ({ id: String(i), name: a.name, bib: i + 1, activities: cleanActivities(a.activities, 2026) }))
const party = buildPartyRecap([...members, { id: 'z', name: 'Zero', bib: 7, activities: [] }], 2026, NOW, placeName)
const solo = buildRecap('Marta', members[0].activities, 2026, NOW, placeName)
const empty = buildRecap('Zero', [], 2026, NOW, placeName)
const seconds = (slides: Slide[]) => slides.filter((s) => s.highlight).length * 4

test.each(['en', 'pt'] as const)('every slide in %s is complete and on the canvas', (lang) => {
  for (const slides of [individualSlides(solo, lang, 'km'), individualSlides(empty, lang, 'mi'), partySlides(party, lang, 'km'), partySlides(forSharing(party), lang, 'mi')]) {
    expect(new Set(slides.map((s) => s.id)).size).toBe(slides.length)
    for (const s of slides) {
      expect(`${s.title} ${s.alt}`).not.toMatch(/undefined|NaN|null|Infinity/)
      for (const d of s.details ?? []) {
        expect(d.text).not.toMatch(/undefined|NaN|null/)
        expect(d.x >= 0 && d.y >= 0 && d.x + d.w <= W + 1 && d.y + d.h <= H).toBe(true)
      }
    }
  }
})

test('the automatic video is about half a minute', () => {
  for (const slides of [individualSlides(solo, 'en', 'km'), partySlides(forSharing(party), 'en', 'km')]) {
    expect(seconds(slides)).toBeGreaterThanOrEqual(20)
    expect(seconds(slides)).toBeLessThanOrEqual(36)
  }
})

test('a shared team video never singles out whoever did least', () => {
  const alts = (slides: Slide[]) => slides.filter((s) => s.id !== 'intro').map((s) => s.alt).join(' ')
  expect(alts(partySlides(party, 'en', 'km'))).toMatch(/Sofa Specialist/)
  const shared = partySlides(forSharing(party), 'en', 'km')
  expect(alts(shared)).not.toMatch(/Sofa Specialist|Hibernator|Creative Accountant|[;:] [4-9]\. /)
  const together = shared.at(-1)!
  expect(together.alt).not.toMatch(/Tomás|Zero/)
  expect(together.details).toBeUndefined()
})

test('miles and feet reach every number', () => {
  const alts = individualSlides(solo, 'en', 'mi').map((s) => s.alt).join(' ')
  expect(alts).toMatch(/\d mi/)
  expect(alts).not.toMatch(/\d (km|m)\b/)
})
