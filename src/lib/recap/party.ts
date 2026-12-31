import { formatNumber, formatValue, messages, type Lang, type Units } from '@/lib/i18n'
import type { Contribution, PartyRecap } from '@/lib/stats/party'
import { BOTTOM, COLORS, MARGIN, TOP, W, background, bib, ease, finishLine, kicker, rect, text, type Ctx, type Detail, type Slide } from './canvas'
import { bestsSlide, cardsSlide, placesSlide, sportsSlide, totalsSlide } from './individual'

const WIDTH = W - 2 * MARGIN
const { paper, ink, cobalt, sun, pine, pink, sky, berry } = COLORS

/** Takes the full recap for the app, or `forSharing(recap)` for a video. */
export function partySlides(recap: PartyRecap, lang: Lang, units: Units): Slide[] {
  const m = messages[lang]
  const s = m.slides
  const member = new Map(recap.members.map((x) => [x.id, x]))
  const name = (id: string) => member.get(id)!.name
  const number = (v: number) => formatNumber(v, lang)

  /** Everyone's race bib, between `top` and `top + height`. */
  function lineUp(ctx: Ctx, top: number, height: number, t: number) {
    const fits = (across: number) => Math.min((WIDTH - (across - 1) * 30) / across, (height / Math.ceil(recap.members.length / across) - 24) / 0.72)
    const across = [2, 3, 4, 5].reduce((a, b) => (fits(b) > fits(a) ? b : a))
    const width = fits(across)
    recap.members.forEach((x, i) => {
      const row = Math.floor(i / across)
      const inRow = Math.min(across, recap.members.length - row * across)
      const left = (W - inRow * width - (inRow - 1) * 30) / 2
      bib(ctx, left + (i % across) * (width + 30), top + row * (width * 0.72 + 24) + (1 - ease(t, i * 0.08)) * 1200, width, String(x.bib), x.name, sun)
    })
  }

  /** The team's total, and one bar that each person picks up where the last one stopped. */
  function relay(id: string, title: string, { unit, total, parts }: Contribution, [back, front, accent]: [string, string, string]): Slide {
    const step = Math.min(170, 820 / parts.length)
    const size = Math.min(84, step * 0.56)
    let from = 0
    const legs = parts.map((p) => ({ ...p, from: (from += p.share) - p.share }))
    return {
      id,
      title,
      alt: `${title}. ${s.team}: ${formatValue(unit, total, lang, units)}. ${parts.map((p) => `${name(p.member)}: ${formatValue(unit, p.value, lang, units)}`).join(', ')}.`,
      highlight: true,
      draw(ctx, t) {
        background(ctx, back)
        kicker(ctx, title, front)
        text(ctx, formatValue(unit, total * ease(t, 0, 2), lang, units).toUpperCase(), MARGIN - 6, 640, { size: 330, color: accent })
        legs.forEach((p, i) => {
          const y = 720 + i * step
          const shown = ease(t, i * 0.12, 0.6)
          ctx.globalAlpha = shown
          text(ctx, name(p.member), MARGIN, y + size * 0.8, { size, weight: 600, color: front, maxWidth: 560 })
          text(ctx, formatValue(unit, p.value, lang, units), W - MARGIN, y + size * 0.8, { size, color: front, align: 'right', maxWidth: 340 })
          rect(ctx, MARGIN, y + step * 0.6, WIDTH, step * 0.2, front, 0.2 * shown)
          rect(ctx, MARGIN + p.from * WIDTH, y + step * 0.6, Math.max(6, p.share * WIDTH * shown), step * 0.2, accent)
        })
      },
    }
  }

  const slides: Slide[] = [{
    id: 'intro',
    title: s.team,
    alt: `${s.teamIntro.join(' ')}, ${recap.year}${recap.soFar ? ` (${s.soFar})` : ''}. ${s.team}: ${recap.members.map((x) => `${x.bib} ${x.name}`).join(', ')}.`,
    highlight: true,
    draw(ctx, t) {
      background(ctx, cobalt)
      text(ctx, `${recap.year}${recap.soFar ? ` · ${s.soFar}` : ''}`.toUpperCase(), MARGIN, TOP + 80, { size: 90, weight: 600, color: sun })
      text(ctx, s.teamIntro[0].toUpperCase(), MARGIN, 530, { size: 210, color: paper })
      text(ctx, s.teamIntro[1].toUpperCase(), MARGIN, 710, { size: 210, color: paper })
      lineUp(ctx, 790, 760, t)
    },
  }]

  slides.push({ ...totalsSlide(s.teamMoving, recap.totals, lang, units), highlight: true })
  const hours = recap.contributions.find((c) => c.unit === 'time')
  if (hours) slides.push(relay('hours', s.everyHour, hours, [ink, paper, sun]))
  if (recap.sports.length) slides.push({ ...sportsSlide(recap.sports, s.teamSports, lang, units), highlight: true })

  const looks: [string, string, string][] = [[sky, ink, cobalt], [pine, paper, sun], [berry, paper, sun]]
  recap.shared.forEach((x, i) => slides.push({ ...relay(`sport-${x.sport}`, m.sports[x.sport], x, looks[i % looks.length]), highlight: i < 2 }))

  const { activities, races, everyone, allRaces } = recap.joint
  const cards = [
    allRaces > 0 && [number(races || allRaces), races ? s.jointRaces(races, allRaces) : s.teamRaces(allRaces)],
    activities > 0 && [number(activities), s.jointActivities(activities)],
    everyone > 0 && recap.members.length > 2 && [number(everyone), s.jointEveryone],
  ].filter((x): x is [string, string] => Array.isArray(x))
  if (cards.length) slides.push({ ...cardsSlide('joint', s.joint, cards, paper), highlight: true })

  if (recap.records.length) {
    slides.push({ ...bestsSlide(recap.records.map((r) => ({ ...r, who: r.members.map(name).join(', ') })), 0, lang), highlight: true })
  }

  const PER_SLIDE = 4
  for (let from = 0; from < recap.awards.length; from += PER_SLIDE) {
    const awards = recap.awards.slice(from, from + PER_SLIDE).map((a) => {
      const [title, reason] = m.awards[a.id]
      return { title, reason: reason(a, units), who: member.get(a.member)! }
    })
    const page = from / PER_SLIDE + 1
    slides.push({
      id: `awards-${page}`,
      title: `${s.awards} ${page}`,
      alt: `${s.awards}: ${awards.map((a) => `${a.title}, ${a.who.name}, ${a.reason}`).join('; ')}.`,
      highlight: page <= 2,
      draw(ctx, t) {
        background(ctx, pink)
        kicker(ctx, s.awards)
        awards.forEach((a, i) => {
          const y = 390 + i * 295
          const x = MARGIN + (1 - ease(t, 0.1 + i * 0.25, 0.6)) * W
          rect(ctx, x, y, WIDTH, 270, '#fff')
          rect(ctx, x, y, 210, 270, ink)
          text(ctx, String(a.who.bib), x + 105, y + 180, { size: 170, color: paper, align: 'center', maxWidth: 170 })
          text(ctx, a.title.toUpperCase(), x + 245, y + 95, { size: 88, maxWidth: 640 })
          text(ctx, a.who.name, x + 245, y + 165, { size: 66, weight: 600, color: cobalt, maxWidth: 640 })
          text(ctx, a.reason, x + 245, y + 228, { size: 54, weight: 600, maxWidth: 640 })
        })
      },
    })
  }

  if (recap.duo) {
    const { members: [a, b], count } = recap.duo
    slides.push({
      id: 'duo',
      title: s.duo,
      alt: `${s.duo}: ${name(a)}, ${name(b)}. ${count} ${s.duoLine(count)}.`,
      draw(ctx, t) {
        background(ctx, berry)
        kicker(ctx, s.duo, paper)
        const apart = (1 - ease(t)) * W
        bib(ctx, MARGIN - apart, 420, 500, String(member.get(a)!.bib), name(a), sun)
        bib(ctx, W - MARGIN - 500 + apart, 620, 500, String(member.get(b)!.bib), name(b), pink)
        text(ctx, number(count), MARGIN - 8, 1380, { size: 440, color: sun, maxWidth: 700 })
        text(ctx, s.duoLine(count).toUpperCase(), MARGIN, 1510, { size: 110, weight: 600, color: paper })
      },
    })
  }

  if (recap.trips.length) slides.push({ ...placesSlide(recap.trips.map((t) => ({ ...t, label: name(t.member) })), lang), highlight: true })

  // Ten people can't have ten tellable-apart colours, so bib numbers say who is who.
  const rows = recap.contributions.map((c, i) => {
    let x = MARGIN
    const parts = c.parts.map((p, pick) => {
      const part = { ...p, pick, x, w: p.share * WIDTH }
      x += part.w
      return part
    })
    return { ...c, parts, y: 400 + i * 198 }
  })
  const percent = (share: number) => `${Math.round(share * 100)}%`
  const chip = { w: WIDTH / 5, h: 74, y: 1400 }
  const chips = recap.members.map((x, i) => ({ ...x, pick: i, x: MARGIN + (i % 5) * chip.w, y: chip.y + Math.floor(i / 5) * chip.h }))
  if (rows.length) slides.push({
    id: 'together',
    title: s.together,
    alt: `${s.together}. ${rows.map((r) => `${m.units[r.unit]}: ${formatValue(r.unit, r.total, lang, units)} (${r.parts.map((p) => `${name(p.member)} ${percent(p.share)}`).join(', ')})`).join('. ')}.`,
    highlight: true,
    details: [
      ...rows.flatMap((r) => r.parts.filter((p) => p.w >= 40).map((p): Detail => ({
        x: p.x, y: r.y + 86, w: p.w, h: 86, pick: p.pick, text: `${name(p.member)}: ${formatValue(r.unit, p.value, lang, units)} (${percent(p.share)}), ${m.units[r.unit].toLowerCase()}`,
      }))),
      ...chips.map((x): Detail => ({
        x: x.x, y: x.y, w: chip.w, h: chip.h, pick: x.pick,
        text: `${x.name}: ${rows.map((r) => `${m.units[r.unit].toLowerCase()} ${percent(r.parts[x.pick].share)}`).join(', ')}`,
      })),
    ],
    draw(ctx, t, picked) {
      background(ctx, pine)
      kicker(ctx, s.together, paper)
      rows.forEach((r, i) => {
        const grown = ease(t, 0.2 + i * 0.15)
        text(ctx, m.units[r.unit], MARGIN, r.y + 66, { size: 62, weight: 600, color: paper, maxWidth: 420 })
        text(ctx, formatValue(r.unit, r.total * grown, lang, units), W - MARGIN, r.y + 66, { size: 82, color: paper, align: 'right', maxWidth: 440 })
        for (const p of r.parts) {
          if (p.w * grown < 1) continue
          const lit = p.pick === picked
          rect(ctx, MARGIN + (p.x - MARGIN) * grown, r.y + 86, Math.max(2, p.w * grown - 4), 86, lit ? sun : paper, lit ? 1 : 0.28)
          if (p.w * grown >= 40) {
            text(ctx, String(member.get(p.member)!.bib), MARGIN + (p.x - MARGIN + p.w / 2) * grown, r.y + 148, { size: 58, color: lit ? ink : paper, align: 'center', maxWidth: p.w * grown - 14 })
          }
        }
      })
      for (const c of chips) {
        text(ctx, `${c.bib} ${c.name}`, c.x, c.y + 56, { size: 54, weight: c.pick === picked ? 900 : 600, color: c.pick === picked ? sun : paper, maxWidth: chip.w - 16 })
      }
    },
  })

  const ready = s.ready(recap.year + 1)
  slides.push({
    id: 'ready',
    title: ready.join(' '),
    alt: `${ready.join(' ')} ${recap.members.map((x) => x.name).join(', ')}.`,
    highlight: true,
    draw(ctx, t) {
      background(ctx, cobalt)
      ready.forEach((line, i) => text(ctx, line.toUpperCase(), MARGIN, 480 + i * 210, { size: 250, color: i === ready.length - 1 ? sun : paper }))
      lineUp(ctx, 980, 430, t)
      finishLine(ctx, BOTTOM - 120, t, paper)
    },
  })
  return slides
}
