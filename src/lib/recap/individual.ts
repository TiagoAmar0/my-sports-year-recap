import { formatClock, formatDate, formatDuration, formatNumber, formatPlace, formatValue, messages, monthName, shortPlace, weekdayName, type Lang, type Units } from '@/lib/i18n'
import type { Highlight, Recap, Totals } from '@/lib/stats/individual'
import type { PartyRecap, Unit } from '@/lib/stats/party'
import type { Trip } from '@/lib/stats/places'
import type { Best } from '@/lib/strava/bests'
import { BY_DISTANCE } from '@/lib/strava/clean'
import { BOTTOM, COLORS, MARGIN, TOP, W, background, bib, ease, finishLine, kicker, rect, text, textWidth, type Ctx, type Detail, type Slide } from './canvas'
import { LABELS, arrow, globe, pin, placeLabels, regionMap, routeArt } from './map'

const WIDTH = W - 2 * MARGIN
const { paper, ink, cobalt, sun, pine, pink, sky, berry } = COLORS

/** Vertical bars along one baseline, with the biggest picked out. */
function columns(ctx: Ctx, values: number[], y: number, h: number, t: number, color: string, accent: string, picked?: number) {
  const max = Math.max(...values)
  const step = WIDTH / values.length
  const lit = picked ?? values.indexOf(max)
  values.forEach((v, i) => {
    const height = Math.max(6, (v / max) * h * ease(t, 0.2 + i * 0.03))
    rect(ctx, MARGIN + i * step, y - height, step - 8, height, i === lit ? accent : color, i === lit ? 1 : 0.45)
  })
}

export function tripSlide(trip: Trip, i: number, lang: Lang, units: Units): Slide {
  const m = messages[lang].slides
  const place = formatPlace(trip.place, lang)
  const [town, country] = place.split(/, (?=[^,]*$)/)
  const line = m.trip(formatValue('distance', trip.away * 1000, lang, units), trip.count)
  const drawGlobe = globe(trip.at)
  return {
    id: `trip-${i + 1}`,
    title: place,
    alt: `${place}. ${line}.`,
    draw(ctx, t) {
      background(ctx, cobalt)
      drawGlobe(ctx, 960, t)
      rect(ctx, 0, TOP - 30, W, country ? 330 : 230, sun)
      text(ctx, town.toUpperCase(), MARGIN, TOP + 150, { size: 200 })
      if (country) text(ctx, country.toUpperCase(), MARGIN, TOP + 255, { size: 90, weight: 600 })
      rect(ctx, 0, BOTTOM - 130, W, 130, ink)
      text(ctx, line, MARGIN, BOTTOM - 42, { size: 70, weight: 600, color: paper })
      if (trip.route.length > 1) {
        const x = W - MARGIN - 330 + (1 - ease(t, 1.2, 0.6)) * 500
        rect(ctx, x, BOTTOM - 490, 330, 330, '#fff')
        routeArt(ctx, trip.route, x + 40, BOTTOM - 450, 250, ease(t, 1.5, 1))
      }
    },
  }
}

/** Hours in big numbers, with the other totals below. */
export function totalsSlide(title: string, totals: Totals, lang: Lang, units: Units): Slide {
  const m = messages[lang]
  const s = m.slides
  const value = (unit: Unit, v: number) => formatValue(unit, v, lang, units)
  const number = (v: number) => formatNumber(v, lang)
  const hours = Math.round(totals.moving / 3600)
  const facts = [[number(totals.count), m.units.count], ...(['distance', 'climb'] as const).filter((u) => totals[u] > 0).map((u) => [value(u, totals[u]), m.units[u]])]
  return {
    id: 'totals',
    title: m.units.time,
    alt: `${title} ${hours} ${s.hours(hours)}. ${facts.map(([v, label]) => `${label}: ${v}`).join('. ')}.`,
    draw(ctx, t) {
      background(ctx, sun)
      kicker(ctx, title)
      // Higher from 1,000 up, so the comma stays clear of the next line.
      text(ctx, number(Math.round(hours * ease(t))), MARGIN - 10, hours < 1000 ? 900 : 840, { size: 640 })
      text(ctx, s.hours(hours).toUpperCase(), MARGIN, 1100, { size: 240 })
      facts.forEach(([v, label], i) => {
        const y = 1250 + i * 120
        rect(ctx, MARGIN, y - 92, WIDTH * ease(t, 0.4 + i * 0.15), 6, ink)
        text(ctx, label, MARGIN, y, { size: 74, weight: 600, maxWidth: 440 })
        text(ctx, v, W - MARGIN, y, { size: 84, align: 'right', maxWidth: 460 })
      })
    },
  }
}

/** Up to three big facts. */
export function cardsSlide(id: string, title: string, cards: [value: string, line: string][], back: string, front: string = ink, middle: string = cobalt): Slide {
  return {
    id,
    title,
    alt: `${title}. ${cards.map(([v, line]) => `${v}: ${line}`).join('. ')}.`,
    draw(ctx, t) {
      background(ctx, back)
      kicker(ctx, title, front)
      cards.forEach(([v, line], i) => {
        const y = 400 + i * 390
        const x = MARGIN + (1 - ease(t, 0.1 + i * 0.3, 0.7)) * W
        rect(ctx, x, y, WIDTH, 350, i === 1 ? middle : ink)
        text(ctx, v.toUpperCase(), x + 40, y + 225, { size: 230, color: i === 1 ? paper : sun, maxWidth: WIDTH - 80 })
        text(ctx, line, x + 40, y + 310, { size: 62, weight: 600, color: paper, maxWidth: WIDTH - 80 })
      })
    },
  }
}

export function sportsSlide(sports: PartyRecap['sports'], title: string, lang: Lang, units: Units): Slide {
  const m = messages[lang]
  const value = (unit: Unit, v: number) => formatValue(unit, v, lang, units)
  const number = (v: number) => formatNumber(v, lang)
  const rowHeight = Math.min(300, 1150 / sports.length)
  const big = rowHeight * 0.48
  return {
    id: 'sports',
    title,
    alt: `${title}: ${sports.map((x) => `${m.sports[x.sport]}, ${value('time', x.moving)}`).join('; ')}.`,
    details: sports.map((x, i): Detail => ({
      x: MARGIN, y: 400 + i * rowHeight, w: WIDTH, h: rowHeight - 10, pick: i,
      text: [m.sports[x.sport], `${m.units.count}: ${number(x.count)}`, BY_DISTANCE.has(x.sport) && x.distance > 0 && value('distance', x.distance), x.climb > 0 && `${m.units.climb}: ${value('climb', x.climb)}`].filter(Boolean).join(' · '),
    })),
    draw(ctx, t, picked) {
      background(ctx, pink)
      kicker(ctx, title)
      sports.forEach((x, i) => {
        const y = 400 + i * rowHeight
        const lit = i === (picked ?? 0)
        text(ctx, m.sports[x.sport].toUpperCase(), MARGIN, y + big, { size: big, maxWidth: 600 })
        text(ctx, value('time', x.moving), W - MARGIN, y + big, { size: big * 0.9, weight: 600, align: 'right', maxWidth: 290 })
        rect(ctx, MARGIN, y + big + 24, Math.max(8, (x.moving / sports[0].moving) * WIDTH * ease(t, 0.15 + i * 0.1)), rowHeight * 0.27, ink, lit ? 1 : 0.4)
      })
    },
  }
}

/** `name` goes under each time, and `who` big beside it. */
export function bestsSlide<T extends Best & { name?: string; who?: string }>(bests: T[], prs: number, lang: Lang, detail?: (b: T) => string): Slide {
  const m = messages[lang]
  const s = m.slides
  const step = Math.min(290, 1040 / Math.max(1, bests.length))
  const clock = (b: (typeof bests)[number]) => `${b.approx ? '≈ ' : ''}${formatClock(b.seconds)}`
  return {
    id: 'bests',
    title: s.bests,
    alt: `${s.bests}. ${[...bests.map((b) => `${m.distances[b.distance]}: ${clock(b)}${b.pr ? ` (${s.personal})` : ''}, ${b.name ?? b.who}`), ...(prs ? [s.segments(prs)] : [])].join('. ')}.`,
    details: detail && bests.map((b, i): Detail => ({ x: MARGIN, y: 390 + i * step, w: WIDTH, h: step - 10, pick: i, text: detail(b) })),
    draw(ctx, t, picked) {
      background(ctx, sun)
      kicker(ctx, s.bests)
      bests.forEach((b, i) => {
        const y = 390 + i * step
        const shown = ease(t, 0.1 + i * 0.2)
        rect(ctx, MARGIN, y, WIDTH * shown, 8, ink)
        text(ctx, m.distances[b.distance].toUpperCase(), MARGIN, y + 70, { size: 62, weight: 600, color: picked === i ? cobalt : ink, maxWidth: 480 })
        ctx.globalAlpha = shown
        text(ctx, clock(b), MARGIN - 6, y + step - 74, { size: (step - 160) / 0.7, color: picked === i ? cobalt : ink })
        if (b.name) text(ctx, b.name, MARGIN, y + step - 22, { size: 48, weight: 600 })
        if (b.who) text(ctx, b.who, W - MARGIN, y + step - 74, { size: 100, weight: 600, align: 'right', maxWidth: 420 })
        ctx.globalAlpha = 1
        if (b.pr) {
          const w = textWidth(ctx, s.personal, 52) + 40
          rect(ctx, W - MARGIN - w, y + 28, w, 70, cobalt)
          text(ctx, s.personal, W - MARGIN - w + 20, y + 81, { size: 52, weight: 600, color: paper })
        }
      })
      if (prs) {
        if (!bests.length) text(ctx, formatNumber(Math.round(prs * ease(t)), lang), MARGIN - 8, 1000, { size: 560 })
        rect(ctx, 0, BOTTOM - 110, W, 110, ink)
        text(ctx, s.segments(prs), MARGIN, BOTTOM - 34, { size: 66, weight: 600, color: paper })
      }
    },
  }
}

/** Best first. The first ones that exist make the automatic video. */
const HIGHLIGHTS = ['intro', 'totals', 'summary', 'bests', 'races', 'places', 'persona', 'trip-1', 'compare', 'sports', 'calendar', 'longest']
const HIGHLIGHT_COUNT = 9

export function individualSlides(recap: Recap, lang: Lang, units: Units): Slide[] {
  const m = messages[lang]
  const s = m.slides
  const { totals } = recap
  const value = (unit: Parameters<typeof formatValue>[0], v: number) => formatValue(unit, v, lang, units)
  const number = (v: number) => formatNumber(v, lang)

  const intro: Slide = {
    id: 'intro',
    title: s.intro.join(' '),
    alt: `${s.intro.join(' ')}, ${recap.year}${recap.soFar ? ` (${s.soFar})` : ''}. ${recap.name}.`,
    highlight: true,
    draw(ctx, t) {
      background(ctx, cobalt)
      finishLine(ctx, TOP, t, paper)
      text(ctx, s.intro[0].toUpperCase(), MARGIN, 690, { size: 330, color: paper })
      text(ctx, s.intro[1].toUpperCase(), MARGIN, 950, { size: 330, color: paper })
      bib(ctx, W / 2 - 330, 1030 + (1 - ease(t)) * 700, 660, String(recap.year), recap.name, sun)
      if (recap.soFar) text(ctx, s.soFar.toUpperCase(), W / 2, 1100 + (1 - ease(t)) * 700, { size: 64, align: 'center' })
    },
  }

  if (!totals.count) {
    return [intro, {
      id: 'empty',
      title: s.empty.join(' '),
      alt: `${s.empty.join(' ')}. ${s.emptyLine}`,
      highlight: true,
      draw(ctx, t) {
        background(ctx, sky)
        text(ctx, s.empty[0].toUpperCase(), MARGIN, 760, { size: 330 })
        text(ctx, s.empty[1].toUpperCase(), MARGIN, 1020, { size: 330 })
        text(ctx, s.emptyLine, MARGIN, 1180, { size: 70, weight: 600 })
        finishLine(ctx, BOTTOM - 120, t)
      },
    }]
  }

  const slides: Slide[] = [intro]
  slides.push(totalsSlide(s.moving, totals, lang, units))

  const { everests, reach, matches } = recap.comparisons
  const comparisons = [
    everests && [formatNumber(everests, lang, everests < 10 ? 1 : 0), s.everests(everests)],
    reach && [reach[lang], s.reach],
    matches && [number(matches), s.matches(matches)],
  ].filter((x): x is [string, string] => Array.isArray(x))
  if (comparisons.length) slides.push(cardsSlide('compare', s.compare, comparisons, sky))

  slides.push(sportsSlide(recap.sports.slice(0, 6), s.sports, lang, units))

  const starts = Array.from({ length: 12 }, (_, i) => (Date.UTC(recap.year, i, 1) - Date.UTC(recap.year, 0, 1)) / 86400_000)
  const busiest = Math.max(...recap.days)
  const streak = recap.streak && s.streak(recap.streak.days, formatDate(recap.streak.from, lang), formatDate(recap.streak.to, lang))
  const monthDays = starts.map((from, i) => recap.days.slice(from, starts[i + 1]))
  slides.push({
    id: 'calendar',
    title: s.calendar,
    alt: `${s.calendar}: ${recap.activeDays}. ${streak}.`,
    details: monthDays.map((days, i): Detail => {
      const active = days.filter(Boolean).length
      return { x: MARGIN, y: 720 + i * 62, w: WIDTH, h: 62, pick: i, text: `${monthName(i, lang)}: ${value('days', active)}, ${value('time', recap.months[i])}` }
    }),
    draw(ctx, t, picked) {
      background(ctx, pine)
      kicker(ctx, s.calendar, paper)
      text(ctx, number(Math.round(recap.activeDays * ease(t))), MARGIN - 6, 670, { size: 420, color: sun })
      monthDays.forEach((days, month) => {
        const y = 720 + month * 62
        text(ctx, monthName(month, lang)[0].toUpperCase(), MARGIN + 20, y + 46, { size: 50, weight: 600, color: paper, align: 'center' })
        days.forEach((seconds, day) => {
          const alpha = seconds ? 0.45 + 0.55 * Math.sqrt(seconds / busiest) : 0.12
          const shown = ease(t, 0.2 + (starts[month] + day) * 0.004, 0.3)
          rect(ctx, MARGIN + 60 + day * 27.8, y + 4, 23, 52, paper, alpha * shown * (picked === undefined || picked === month ? 1 : 0.35))
        })
      })
      if (streak) text(ctx, streak, MARGIN, BOTTOM - 20, { size: 62, weight: 600, color: paper })
    },
  })

  const month = recap.months.indexOf(Math.max(...recap.months))
  slides.push({
    id: 'month',
    title: s.month,
    alt: `${s.month}: ${monthName(month, lang)}, ${value('time', recap.months[month])}.`,
    details: recap.months.map((seconds, i): Detail => ({
      x: MARGIN + (i * WIDTH) / 12, y: 800, w: WIDTH / 12, h: 760, pick: i, text: `${monthName(i, lang)}: ${value('time', seconds)}`,
    })),
    draw(ctx, t, picked) {
      background(ctx, berry)
      kicker(ctx, s.month, paper)
      text(ctx, monthName(month, lang).toUpperCase(), MARGIN, 600, { size: 300, color: paper })
      text(ctx, value('time', recap.months[month]), MARGIN, 760, { size: 130, weight: 600, color: sun })
      columns(ctx, recap.months, 1480, 620, t, paper, sun, picked)
      recap.months.forEach((_, i) => text(ctx, monthName(i, lang)[0].toUpperCase(), MARGIN + ((i + 0.5) * WIDTH) / 12 - 4, BOTTOM - 20, { size: 52, weight: 600, color: paper, align: 'center' }))
    },
  })

  const weekday = recap.weekdays.indexOf(Math.max(...recap.weekdays))
  const hour = recap.hours.indexOf(Math.max(...recap.hours))
  slides.push({
    id: 'rhythm',
    title: s.day,
    alt: `${s.day}: ${weekdayName(weekday, lang)}. ${s.hour}: ${m.hour(hour)}.`,
    draw(ctx, t) {
      background(ctx, sky)
      kicker(ctx, s.day)
      text(ctx, weekdayName(weekday, lang).toUpperCase(), MARGIN, 590, { size: 300 })
      columns(ctx, recap.weekdays, 850, 200, t, ink, cobalt)
      recap.weekdays.forEach((_, i) => text(ctx, weekdayName(i, lang).slice(0, 3).toUpperCase(), MARGIN + ((i + 0.5) * WIDTH) / 7 - 4, 910, { size: 50, weight: 600, align: 'center' }))
      text(ctx, s.hour.toUpperCase(), MARGIN, 1060, { size: 96, weight: 600 })
      text(ctx, m.hour(hour).toUpperCase(), W - MARGIN, 1130, { size: 220, align: 'right', maxWidth: 420 })
      columns(ctx, recap.hours, 1480, 270, t, ink, cobalt)
      for (const h of [0, 6, 12, 18]) text(ctx, m.hour(h), MARGIN + (h * WIDTH) / 24, BOTTOM - 20, { size: 50, weight: 600 })
    },
  })

  const { early, late, high, rest } = recap.extremes
  const when = (x: { name: string; date: string }) => `${x.name}, ${formatDate(x.date, lang)}`
  const extremes = [
    early && [s.early, early.time, when(early)],
    late && [s.late, late.time, when(late)],
    high && high.metres >= 100 && [s.high, value('climb', high.metres), when(high)],
    rest && rest.days >= 3 && [s.rest, value('days', rest.days), s.range(formatDate(rest.from, lang), formatDate(rest.to, lang))],
  ].filter((x): x is [string, string, string] => Array.isArray(x))
  if (extremes.length > 1) {
    slides.push({
      id: 'extremes',
      title: s.extremes,
      alt: `${s.extremes}. ${extremes.map(([label, v, line]) => `${label}: ${v}, ${line}`).join('. ')}.`,
      draw(ctx, t) {
        background(ctx, ink)
        kicker(ctx, s.extremes, paper)
        extremes.forEach(([label, v, line], i) => {
          const y = 390 + i * 292
          ctx.globalAlpha = ease(t, 0.1 + i * 0.25)
          rect(ctx, MARGIN, y, WIDTH, 6, paper, ctx.globalAlpha)
          ctx.globalAlpha = ease(t, 0.1 + i * 0.25)
          text(ctx, label, MARGIN, y + 72, { size: 58, weight: 600, color: paper })
          text(ctx, v, MARGIN - 4, y + 198, { size: 150, color: sun })
          text(ctx, line, MARGIN, y + 274, { size: 50, weight: 600, color: paper })
          ctx.globalAlpha = 1
        })
      },
    })
  }

  const { bests, prs, races } = recap
  if (bests.length || prs) slides.push(bestsSlide(bests, prs, lang, when))

  const RACES_PER_SLIDE = 7
  for (let from = 0; from < races.length; from += RACES_PER_SLIDE) {
    const listed = races.slice(from, from + RACES_PER_SLIDE)
    const page = from / RACES_PER_SLIDE + 1
    const step = Math.min(144, 866 / listed.length)
    const facts = (r: (typeof races)[number]) => [formatDate(r.date, lang), r.distance > 0 ? value('distance', r.distance) : m.sports[r.sport]].join(', ')
    slides.push({
      id: page > 1 ? `races-${page}` : 'races',
      title: races.length > RACES_PER_SLIDE ? `${s.races} ${page}` : s.races,
      alt: `${s.races}: ${number(races.length)}. ${listed.map((r) => `${r.name}, ${facts(r)}, ${formatClock(r.seconds)}`).join('; ')}.`,
      draw(ctx, t) {
        background(ctx, pine)
        finishLine(ctx, TOP - 30, t, paper)
        text(ctx, number(races.length), MARGIN - 6, 640, { size: 320, color: sun, maxWidth: 420 })
        const after = MARGIN + ctx.measureText(number(races.length)).width + 30
        text(ctx, s.raceCount(races.length).toUpperCase(), after, 640, { size: 190, color: paper, maxWidth: W - MARGIN - after })
        listed.forEach((r, i) => {
          const y = 690 + i * step
          const h = step - 14
          const x = MARGIN + (1 - ease(t, 0.2 + i * 0.12, 0.6)) * W
          rect(ctx, x, y, WIDTH, h, '#fff')
          rect(ctx, x, y, 14, h, sun)
          text(ctx, r.name, x + 40, y + h * 0.48, { size: h * 0.48, maxWidth: 590 })
          text(ctx, facts(r), x + 40, y + h * 0.87, { size: h * 0.34, weight: 600, maxWidth: 590 })
          text(ctx, formatClock(r.seconds), x + WIDTH - 25, y + h * 0.7, { size: h * 0.62, align: 'right', maxWidth: 240 })
        })
      },
    })
  }

  const activity = (id: string, title: string, a: Highlight, big: string, unit: string, facts: string[], colors: [string, string, string]): Slide => ({
    id,
    title,
    alt: `${title}: ${a.name}. ${big} ${unit}. ${facts.join(', ')}.`,
    draw(ctx, t) {
      const [back, front, accent] = colors
      background(ctx, back)
      kicker(ctx, title, front)
      text(ctx, big, MARGIN - 8, 860 + (1 - ease(t)) * 60, { size: 480, color: accent })
      if (unit) text(ctx, unit.toUpperCase(), MARGIN, 1050, { size: 200, color: front })
      rect(ctx, MARGIN, 1130, WIDTH * ease(t, 0.3), 8, front)
      text(ctx, a.name, MARGIN, 1260, { size: 110, color: front })
      facts.forEach((f, i) => text(ctx, f, MARGIN, 1360 + i * 90, { size: 70, weight: 600, color: front }))
    },
  })
  if (recap.longest) {
    const a = recap.longest
    const facts = [`${m.sports[a.sport]}, ${formatDate(a.date, lang)}`, ...(a.distance > 0 ? [value('distance', a.distance)] : [])]
    slides.push(activity('longest', s.longest, a, formatDuration(a.moving), '', facts, [berry, paper, sun]))
  }
  if (recap.kudos) {
    const a = recap.kudos
    slides.push(activity('kudos', s.kudos, a, number(a.kudos), 'kudos', [`${m.sports[a.sport]}, ${formatDate(a.date, lang)}`], [paper, ink, cobalt]))
  }

  if (recap.trips.length) {
    slides.push(placesSlide(recap.trips, lang))
    recap.trips.slice(0, 3).forEach((trip, i) => slides.push(tripSlide(trip, i, lang, units)))
  }

  if (recap.persona) {
    const { id, value: v } = recap.persona
    const [words, reason] = m.personas[id]
    const why = reason(v, units)
    slides.push({
      id: 'persona',
      title: s.persona,
      alt: `${s.persona}: ${words.join(' ')}. ${why}.`,
      draw(ctx, t) {
        background(ctx, pink)
        kicker(ctx, s.persona)
        // A card dealt onto the table.
        const dealt = ease(t, 0.3, 0.8)
        ctx.save()
        ctx.translate(W / 2, 930 + (1 - dealt) * 1300)
        ctx.rotate((-3 + (1 - dealt) * 25) * (Math.PI / 180))
        rect(ctx, -430, -470, 860, 960, ink)
        rect(ctx, -410, -450, 820, 920, '#fff')
        rect(ctx, -410, -450, 820, 150, cobalt)
        text(ctx, recap.name.toUpperCase(), -370, -340, { size: 110, color: paper, maxWidth: 480 })
        text(ctx, String(recap.year), 370, -340, { size: 110, color: sun, align: 'right' })
        words.forEach((word, i) => text(ctx, word.toUpperCase(), 0, words.length > 1 ? -60 + i * 230 : 60, { size: 260, align: 'center', maxWidth: 740 }))
        rect(ctx, -410, 300, 820, 170, sun)
        text(ctx, why, 0, 405, { size: 62, weight: 600, align: 'center', maxWidth: 750 })
        ctx.restore()
      },
    })
  }

  const lines = [
    [m.units.time, value('time', totals.moving)],
    [m.units.count, number(totals.count)],
    ...(['distance', 'climb'] as const).filter((u) => totals[u] > 0).map((u) => [m.units[u], value(u, totals[u])]),
    [m.units.days, number(recap.activeDays)],
    [m.streak, value('days', recap.streak!.days)],
  ]
  slides.push({
    id: 'summary',
    title: s.summary,
    alt: `${s.summary}. ${lines.map((l) => l.join(': ')).join('. ')}.`,
    draw(ctx, t) {
      background(ctx, cobalt)
      kicker(ctx, s.summary, paper)
      rect(ctx, MARGIN, 400, WIDTH, 1000, '#fff')
      rect(ctx, MARGIN, 400, WIDTH, 170, sun)
      text(ctx, recap.name.toUpperCase(), MARGIN + 50, 530, { size: 130, maxWidth: 520 })
      text(ctx, String(recap.year), W - MARGIN - 50, 530, { size: 130, align: 'right' })
      const step = 800 / lines.length
      lines.forEach(([label, v], i) => {
        const y = 570 + step * (i + 0.5) + 30
        ctx.globalAlpha = ease(t, 0.2 + i * 0.12)
        text(ctx, label, MARGIN + 50, y, { size: 64, weight: 600, maxWidth: 440 })
        text(ctx, v, W - MARGIN - 50, y, { size: 96, align: 'right', maxWidth: 340 })
        ctx.globalAlpha = 1
      })
      finishLine(ctx, BOTTOM - 120, t, paper)
    },
  })
  const best = new Set(HIGHLIGHTS.filter((id) => slides.some((x) => x.id === id)).slice(0, HIGHLIGHT_COUNT))
  return slides.map((x) => ({ ...x, highlight: best.has(x.id) }))
}

type MapTrip = Trip & { /** Whose trip it is, in a team. */ label?: string }

/** The world, zooming in on where the trips were, with a name on every pin. */
export function placesSlide(trips: MapTrip[], lang: Lang): Slide {
  const s = messages[lang].slides
  // Two trips to one town share a pin.
  const spots = Object.values(Object.groupBy(trips, (t) => formatPlace(t.place, lang))).map((group) => {
    const [trip] = group!
    const names = [...new Set(group!.map((t) => t.label).filter(Boolean))]
    const who = names.length > 3 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ')
    const when = group!.map((t) => [s.range(formatDate(t.from, lang), formatDate(t.to, lang)), t.label].filter(Boolean).join(', '))
    return { at: trip.at, tag: [shortPlace(trip.place, lang), who].filter(Boolean).join(' · '), text: `${formatPlace(trip.place, lang)}: ${when.join('; ')}` }
  })
  const map = regionMap(spots.map((x) => x.at))
  const settled = map.pins(1)
  const SIZE = 58
  const HEIGHT = 80
  let labels: ReturnType<typeof placeLabels> | undefined
  return {
    id: 'places',
    title: s.places,
    alt: `${s.places}: ${spots.map((x) => x.text).join('. ')}.`,
    details: settled.map(({ x, y }, i): Detail => ({ x: Math.min(W - 110, Math.max(0, x - 55)), y: y - 55, w: 110, h: 110, pick: i, text: spots[i].text })),
    draw(ctx, t, picked) {
      background(ctx, sky)
      const zoomed = Math.min(1, Math.max(0, (t - 0.7) / 1.2))
      const done = zoomed * zoomed * (3 - 2 * zoomed)
      map.draw(ctx, done)
      rect(ctx, 0, TOP - 30, W, 150, sun)
      kicker(ctx, s.places)
      labels ??= placeLabels(settled.map(({ x, y }, i) => ({ x, y, w: textWidth(ctx, spots[i].tag, SIZE) + 40 })), HEIGHT, LABELS)
      const named = spots.map((_, i) => ease(t, 1.9 + (i * 0.3) / spots.length, 0.3))
      // All lines, then pins, then names, so nothing crosses a name.
      labels.forEach((box, i) => {
        if (!box || !named[i]) return
        const { x, y } = settled[i]
        ctx.globalAlpha = named[i]
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(Math.min(box.x + box.w, Math.max(box.x, x)), Math.min(box.y + box.h, Math.max(box.y, y)))
        ctx.lineWidth = 5
        ctx.strokeStyle = ink
        ctx.stroke()
        ctx.globalAlpha = 1
      })
      map.pins(done).forEach(({ x, y, off, angle }, i) => {
        const dropped = ease(t, 0.1 + (i * 0.4) / spots.length, 0.35)
        const color = picked === i ? pink : sun
        if (off) arrow(ctx, x, y, angle, color)
        else if (dropped) pin(ctx, x, y - (1 - dropped) * 300, 22 * dropped, color)
      })
      labels.forEach((box, i) => {
        if (!box || !named[i]) return
        rect(ctx, box.x, box.y, box.w, box.h, picked === i ? pink : ink, named[i])
        ctx.globalAlpha = named[i]
        text(ctx, spots[i].tag, box.x + 20, box.y + 60, { size: SIZE, weight: 600, color: picked === i ? ink : paper })
        ctx.globalAlpha = 1
      })
    },
  }
}
