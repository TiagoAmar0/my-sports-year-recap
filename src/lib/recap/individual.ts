import { formatDate, formatDuration, formatNumber, formatPlace, formatValue, messages, monthName, splitValue, weekdayName, type Lang, type Units } from '@/lib/i18n'
import type { Highlight, Recap } from '@/lib/stats/individual'
import type { Trip } from '@/lib/stats/places'
import { BY_DISTANCE } from '@/lib/strava/clean'
import { BOTTOM, COLORS, MARGIN, TOP, W, background, bib, ease, finishLine, kicker, rect, text, type Ctx, type Detail, type Slide } from './canvas'
import { globe, pin, routeArt, worldMap } from './map'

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

export function tripSlide(trip: Trip, i: number, lang: Lang, units: Units, highlight: boolean): Slide {
  const m = messages[lang].slides
  const place = formatPlace(trip.place, lang)
  const [town, country] = place.split(/, (?=[^,]*$)/)
  const line = m.trip(formatValue('distance', trip.away * 1000, lang, units), trip.count)
  const drawGlobe = globe(trip.at)
  return {
    id: `trip-${i + 1}`,
    title: place,
    alt: `${place}. ${line}.`,
    highlight,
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
  const hours = Math.round(totals.moving / 3600)
  const facts = [[number(totals.count), m.units.count], ...(['distance', 'climb'] as const).filter((u) => totals[u] > 0).map((u) => [value(u, totals[u]), m.units[u]])]
  slides.push({
    id: 'totals',
    title: m.units.time,
    alt: `${s.moving} ${hours} ${s.hours(hours)}. ${facts.map(([v, label]) => `${label}: ${v}`).join('. ')}.`,
    highlight: true,
    draw(ctx, t) {
      background(ctx, sun)
      kicker(ctx, s.moving)
      text(ctx, number(Math.round(hours * ease(t))), MARGIN - 10, 900, { size: 640 })
      text(ctx, s.hours(hours).toUpperCase(), MARGIN, 1100, { size: 240 })
      facts.forEach(([v, label], i) => {
        const y = 1250 + i * 120
        rect(ctx, MARGIN, y - 92, WIDTH * ease(t, 0.4 + i * 0.15), 6, ink)
        text(ctx, label, MARGIN, y, { size: 74, weight: 600, maxWidth: 440 })
        text(ctx, v, W - MARGIN, y, { size: 84, align: 'right', maxWidth: 460 })
      })
    },
  })

  const top = recap.sports.slice(0, 6)
  const rowHeight = Math.min(300, 1150 / top.length)
  const big = rowHeight * 0.48
  slides.push({
    id: 'sports',
    title: s.sports,
    alt: `${s.sports}: ${top.map((x) => `${m.sports[x.sport]}, ${value('time', x.moving)}`).join('; ')}.`,
    highlight: true,
    details: top.map((x, i): Detail => ({
      x: MARGIN, y: 400 + i * rowHeight, w: WIDTH, h: rowHeight - 10, pick: i,
      text: [m.sports[x.sport], `${m.units.count}: ${number(x.count)}`, BY_DISTANCE.has(x.sport) && x.distance > 0 && value('distance', x.distance), x.climb > 0 && `${m.units.climb}: ${value('climb', x.climb)}`].filter(Boolean).join(' · '),
    })),
    draw(ctx, t, picked) {
      background(ctx, pink)
      kicker(ctx, s.sports)
      top.forEach((x, i) => {
        const y = 400 + i * rowHeight
        const lit = i === (picked ?? 0)
        text(ctx, m.sports[x.sport].toUpperCase(), MARGIN, y + big, { size: big, maxWidth: 600 })
        text(ctx, value('time', x.moving), W - MARGIN, y + big, { size: big * 0.9, weight: 600, align: 'right', maxWidth: 290 })
        rect(ctx, MARGIN, y + big + 24, Math.max(8, (x.moving / top[0].moving) * WIDTH * ease(t, 0.15 + i * 0.1)), rowHeight * 0.27, ink, lit ? 1 : 0.4)
      })
    },
  })

  const starts = Array.from({ length: 12 }, (_, i) => (Date.UTC(recap.year, i, 1) - Date.UTC(recap.year, 0, 1)) / 86400_000)
  const busiest = Math.max(...recap.days)
  const streak = recap.streak && s.streak(recap.streak.days, formatDate(recap.streak.from, lang), formatDate(recap.streak.to, lang))
  const monthDays = starts.map((from, i) => recap.days.slice(from, starts[i + 1]))
  slides.push({
    id: 'calendar',
    title: s.calendar,
    alt: `${s.calendar}: ${recap.activeDays}. ${streak}.`,
    highlight: true,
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

  const activity = (id: string, title: string, a: Highlight, big: string, unit: string, facts: string[], colors: [string, string, string], highlight = false): Slide => ({
    id,
    title,
    alt: `${title}: ${a.name}. ${big} ${unit}. ${facts.join(', ')}.`,
    highlight,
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
    slides.push(activity('longest', s.longest, a, formatDuration(a.moving), '', facts, [ink, paper, sun], true))
  }
  if (recap.kudos) {
    const a = recap.kudos
    slides.push(activity('kudos', s.kudos, a, number(a.kudos), 'kudos', [`${m.sports[a.sport]}, ${formatDate(a.date, lang)}`], [paper, ink, cobalt]))
  }

  if (recap.trips.length) {
    slides.push(placesSlide(recap.trips.map((t) => ({ ...t, label: '' })), lang))
    recap.trips.forEach((trip, i) => slides.push(tripSlide(trip, i, lang, units, i === 0)))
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
    highlight: true,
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
  return slides
}

/** World map with a pin per trip, and the list below it. */
export function placesSlide(trips: (Trip & { label: string })[], lang: Lang): Slide {
  const s = messages[lang].slides
  const names = trips.map((t) => formatPlace(t.place, lang))
  const map = worldMap(690)
  const step = Math.min(140, 560 / trips.length)
  return {
    id: 'places',
    title: s.places,
    alt: `${s.places}: ${trips.map((t, i) => [names[i], t.label].filter(Boolean).join(', ')).join('; ')}.`,
    highlight: true,
    details: trips.map((t, i): Detail => ({ x: MARGIN, y: 1000 + i * step, w: WIDTH, h: step, pick: i, text: `${names[i]}: ${formatDate(t.from, lang)}${t.to === t.from ? '' : ` – ${formatDate(t.to, lang)}`}` })),
    draw(ctx, t, picked) {
      background(ctx, cobalt)
      map.draw(ctx)
      kicker(ctx, s.places, paper)
      trips.forEach((trip, i) => {
        const [x, y] = map.at(trip.at)
        pin(ctx, x, y, (picked === i ? 30 : 18) * ease(t, 0.3 + i * 0.15), picked === undefined || picked === i ? sun : paper)
        const line = 1000 + (i + 0.72) * step
        text(ctx, names[i], MARGIN, line, { size: step * 0.68, color: picked === i ? sun : paper, maxWidth: trip.label ? 640 : WIDTH })
        if (trip.label) text(ctx, trip.label, W - MARGIN, line, { size: step * 0.6, weight: 600, color: paper, align: 'right', maxWidth: 260 })
      })
    },
  }
}
