import { expect, test } from 'vitest'
import { fakeAthletes, fakeDetail } from '@/lib/fixtures/athletes'
import { buildRecap } from '@/lib/stats/individual'
import { buildPartyRecap, forSharing } from '@/lib/stats/party'
import { placeName } from '@/lib/stats/placeName'
import { withBests } from '@/lib/strava/bests'
import { cleanActivities } from '@/lib/strava/clean'
import { H, W, type Slide } from './canvas'
import { individualSlides } from './individual'
import { partySlides } from './party'

const NOW = new Date('2027-01-05')
const members = await Promise.all(fakeAthletes(2026).map(async (a, i) => ({
  id: String(i), name: a.name, bib: i + 1,
  activities: await withBests(cleanActivities(a.activities, 2026), async (id) => fakeDetail(a.activities.find((x) => x.id === id)!)),
})))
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

test('the automatic video stays under a minute', () => {
  for (const slides of [individualSlides(solo, 'en', 'km'), partySlides(forSharing(party), 'en', 'km')]) {
    expect(seconds(slides)).toBeGreaterThanOrEqual(20)
    expect(seconds(slides)).toBeLessThan(60)
  }
})

test('a shared team video names everyone, without teasing', () => {
  const alts = (slides: Slide[]) => slides.map((s) => s.alt).join(' ')
  expect(alts(partySlides(party, 'en', 'km'))).toMatch(/Sofa Specialist/)
  const shared = partySlides(forSharing(party), 'en', 'km')
  expect(alts(shared)).not.toMatch(/Sofa Specialist|Hibernator|Creative Accountant/)
  for (const { name } of party.members) expect(shared.find((s) => s.id === 'hours')!.alt).toContain(name)
})

test('the team recap ends by looking ahead', () => {
  expect(partySlides(party, 'pt', 'km').at(-1)!.title).toBe('Estamos prontos para 2027?')
  expect(partySlides(party, 'en', 'km').at(-1)!.title).toBe('Are we ready for 2027?')
})

test('the new slides are there, and people without the data don’t get them', () => {
  const ids = (slides: Slide[]) => slides.map((s) => s.id)
  expect(ids(individualSlides(solo, 'en', 'km'))).toEqual(expect.arrayContaining(['compare', 'extremes', 'bests', 'races', 'places', 'persona']))
  expect(ids(partySlides(party, 'en', 'km'))).toEqual(expect.arrayContaining(['totals', 'hours', 'sports', 'sport-run', 'joint', 'bests', 'together']))
  const bare = buildRecap('Rui', members[5].activities, 2026, NOW, placeName)
  expect(ids(individualSlides({ ...bare, races: [], bests: [], prs: 0, persona: null }, 'en', 'km'))).not.toEqual(expect.arrayContaining(['races']))
  expect(individualSlides(solo, 'pt', 'km').find((s) => s.id === 'bests')!.alt).toMatch(/50 km: ≈ \d:\d\d:\d\d/)
})

test('miles and feet reach every number', () => {
  const alts = individualSlides(solo, 'en', 'mi').map((s) => s.alt).join(' ')
  expect(alts).toMatch(/\d mi/)
  expect(alts.replace(/\b(10|50) km:/g, '')).not.toMatch(/\d (km|m)\b/) // "10 km" is the name of an event
})

test('every race is listed, however many there are', () => {
  const races = Array.from({ length: 17 }, (_, i) => ({ ...solo.races[0], name: `Race no. ${i + 1}.` }))
  const slides = individualSlides({ ...solo, races }, 'en', 'km').filter((s) => s.id.startsWith('races'))
  expect(slides.map((s) => s.alt.match(/Race no\. \d+\./g)!.length)).toEqual([7, 7, 3])
  expect(new Set(slides.flatMap((s) => s.alt.match(/Race no\. \d+\./g)!)).size).toBe(17)
})

test('each best time says which activity it came from', () => {
  const { alt } = individualSlides(solo, 'en', 'km').find((s) => s.id === 'bests')!
  for (const b of solo.bests) expect(alt).toContain(b.name)
})
