import { formatNumber, formatValue, messages, type Lang, type Units } from '@/lib/i18n'
import type { Board, PartyRecap } from '@/lib/stats/party'
import { BOTTOM, COLORS, MARGIN, TOP, W, background, bib, ease, finishLine, kicker, rect, text, type Detail, type Slide } from './canvas'
import { placesSlide } from './individual'

const WIDTH = W - 2 * MARGIN
const { paper, ink, cobalt, sun, pine, pink, sky, berry } = COLORS

/** Takes the full recap for the app, or `forSharing(recap)` for a video. */
export function partySlides(recap: PartyRecap, lang: Lang, units: Units): Slide[] {
  const m = messages[lang]
  const s = m.slides
  const member = new Map(recap.members.map((x) => [x.id, x]))
  const name = (id: string) => member.get(id)!.name

  function leaderboard(id: string, title: string, { rows, unit }: Board, [back, front, accent]: [string, string, string]): Slide {
    const step = Math.min(270, 1130 / rows.length)
    // A stray entry or two typed by hand isn't worth a remark.
    const manual = (r: Board['rows'][number]) => (r.manual >= 0.05 && unit !== 'days' ? s.manual(Math.round(r.manual * 100)) : '')
    return {
      id,
      title,
      alt: `${title}: ${rows.map((r) => `${r.rank}. ${[name(r.member), formatValue(unit, r.value, lang, units), manual(r)].filter(Boolean).join(', ')}`).join('; ')}.`,
      draw(ctx, t) {
        background(ctx, back)
        text(ctx, title.toUpperCase(), MARGIN, TOP + 110, { size: 150, color: front })
        rows.forEach((r, i) => {
          const y = 420 + i * step
          const size = Math.min(130, step * 0.52)
          // Last place appears first, so the winner is the reveal.
          const shown = ease(t, (rows.length - 1 - i) * 0.12, 0.6)
          ctx.globalAlpha = shown
          text(ctx, String(r.rank), MARGIN, y + size, { size, color: r.rank === 1 ? accent : front })
          text(ctx, name(r.member), MARGIN + 100, y + size, { size, color: front, maxWidth: manual(r) ? 330 : 500 })
          const after = MARGIN + 120 + ctx.measureText(name(r.member)).width
          text(ctx, manual(r), after, y + size, { size: 44, weight: 600, color: front })
          text(ctx, formatValue(unit, r.value, lang, units), W - MARGIN, y + size, { size: size * 0.9, weight: 600, color: front, align: 'right', maxWidth: 300 })
          ctx.globalAlpha = 1
          rect(ctx, MARGIN, y + size + step * 0.12, Math.max(6, (unit === 'clock' ? rows[0].value / r.value : r.value / rows[0].value) * WIDTH * shown), step * 0.14, r.rank === 1 ? accent : front, r.rank === 1 ? 1 : 0.4)
        })
      },
    }
  }

  const across = recap.members.length > 4 ? 3 : 2
  const down = Math.ceil(recap.members.length / across)
  const bibWidth = Math.min((WIDTH - (across - 1) * 30) / across, (760 / down - 24) / 0.72)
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
      recap.members.forEach((x, i) => {
        const row = Math.floor(i / across)
        const inRow = Math.min(across, recap.members.length - row * across)
        const left = (W - inRow * bibWidth - (inRow - 1) * 30) / 2
        bib(ctx, left + (i % across) * (bibWidth + 30), 790 + row * (bibWidth * 0.72 + 24) + (1 - ease(t, i * 0.08)) * 1200, bibWidth, String(x.bib), x.name, sun)
      })
    },
  }]

  const looks: [string, string, string][] = [[sun, ink, cobalt], [pine, paper, sun], [berry, paper, sun], [sky, ink, cobalt], [ink, paper, sun], [pink, ink, cobalt]]
  recap.boards.forEach((b, i) => slides.push(leaderboard(`board-${b.id}`, b.id === 'streak' ? m.streak : m.units[b.id], b, looks[i % looks.length])))
  recap.sportBoards.forEach((b, i) => slides.push(leaderboard(`sport-${b.sport}`, m.sports[b.sport], b, looks[(i + recap.boards.length) % looks.length])))
  recap.timeBoards.forEach((b, i) => slides.push(leaderboard(`time-${b.distance}`, s.best(m.distances[b.distance]), b, looks[(i + recap.boards.length + recap.sportBoards.length) % looks.length])))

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
      alt: `${s.duo}: ${name(a)}, ${name(b)}. ${count} ${s.duoLine}.`,
      highlight: true,
      draw(ctx, t) {
        background(ctx, sky)
        kicker(ctx, s.duo)
        const apart = (1 - ease(t)) * W
        bib(ctx, MARGIN - apart, 420, 500, String(member.get(a)!.bib), name(a), sun)
        bib(ctx, W - MARGIN - 500 + apart, 620, 500, String(member.get(b)!.bib), name(b), pink)
        text(ctx, formatNumber(count, lang), MARGIN - 8, 1380, { size: 440, maxWidth: 700 })
        text(ctx, s.duoLine.toUpperCase(), MARGIN, 1510, { size: 110, weight: 600 })
      },
    })
  }

  if (recap.trips.length) slides.push({ ...placesSlide(recap.trips.map((t) => ({ ...t, label: name(t.member) })), lang), highlight: true })

  // Ten people can't have ten tellable-apart colours, so bib numbers say who is who and colour marks the top contributor.
  const shared = recap.contributions.some((c) => c.parts.some((p) => p.member === null))
  const rows = recap.contributions.map((c, i) => {
    let x = MARGIN
    const best = c.parts.reduce((a, b) => (b.share > a.share ? b : a))
    const parts = c.parts.map((p) => {
      const part = { ...p, x, w: p.share * WIDTH, best: p === best, pick: recap.members.findIndex((o) => o.id === p.member) }
      x += part.w
      return part
    })
    return { ...c, parts, best, y: 400 + i * 198 }
  })
  const percent = (share: number) => `${Math.round(share * 100)}%`
  const chip = { w: WIDTH / 5, h: 74, y: 1400 }
  const chips = shared ? [] : recap.members.map((x, i) => ({ ...x, pick: i, x: MARGIN + (i % 5) * chip.w, y: chip.y + Math.floor(i / 5) * chip.h }))
  slides.push({
    id: 'together',
    title: s.together,
    alt: `${s.together}. ${rows.map((r) => `${m.units[r.unit]}: ${formatValue(r.unit, r.total, lang, units)} (${r.parts.filter((p) => p.member).map((p) => `${name(p.member!)} ${percent(p.share)}`).join(', ')})`).join('. ')}.`,
    highlight: true,
    details: shared ? undefined : [
      ...rows.flatMap((r) => r.parts.filter((p) => p.w >= 40).map((p): Detail => ({
        x: p.x, y: r.y + 86, w: p.w, h: 86, pick: p.pick, text: `${name(p.member!)}: ${formatValue(r.unit, p.value, lang, units)} (${percent(p.share)}), ${m.units[r.unit].toLowerCase()}`,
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
          const lit = picked === undefined ? p.best : p.pick === picked
          rect(ctx, MARGIN + (p.x - MARGIN) * grown, r.y + 86, Math.max(2, p.w * grown - 4), 86, lit ? sun : paper, lit ? 1 : 0.28)
          const inside = p.member && (shared ? `${name(p.member)} ${percent(p.share)}` : String(member.get(p.member)!.bib))
          if (inside && p.w * grown >= 40) {
            text(ctx, inside, MARGIN + (p.x - MARGIN + p.w / 2) * grown, r.y + 148, { size: 58, color: lit ? ink : paper, align: 'center', maxWidth: p.w * grown - 14 })
          }
        }
      })
      if (shared) finishLine(ctx, BOTTOM - 120, t, paper)
      for (const c of chips) {
        text(ctx, `${c.bib} ${c.name}`, c.x, c.y + 56, { size: 54, weight: c.pick === picked ? 900 : 600, color: c.pick === picked ? sun : paper, maxWidth: chip.w - 16 })
      }
    },
  })
  return slides
}
