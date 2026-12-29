import type { AwardFacts, AwardId } from '@/lib/stats/awards'
import type { Unit } from '@/lib/stats/party'
import type { Place } from '@/lib/stats/places'
import type { Sport } from '@/lib/strava/clean'

export type Lang = 'en' | 'pt'
export const LOCALES: Record<Lang, string> = { en: 'en-GB', pt: 'pt-PT' }

/** Portuguese in Portugal, English everywhere else. */
export const langFor = (country: string | null): Lang => (country?.toUpperCase() === 'PT' ? 'pt' : 'en')

export const formatNumber = (value: number, lang: Lang, digits = 0) =>
  value.toLocaleString(LOCALES[lang], { minimumFractionDigits: digits, maximumFractionDigits: digits })

export type Units = 'km' | 'mi'

/** The number and its unit separately, because slides set them in different sizes. */
export function splitValue(unit: Unit, value: number, lang: Lang, units: Units): [number: string, unit: string] {
  const few = (v: number, digits: number) => formatNumber(v, lang, v > 0 && v < 100 ? digits : 0)
  switch (unit) {
    case 'time': return [few(value / 3600, value < 36_000 ? 1 : 0), 'h']
    case 'distance': return [few(value / (units === 'km' ? 1000 : 1609.344), 1), units]
    case 'climb': return [formatNumber(units === 'km' ? value : value / 0.3048, lang), units === 'km' ? 'm' : 'ft']
    case 'days': return [formatNumber(value, lang), messages[lang].days(value)]
    case 'count': return [formatNumber(value, lang), '']
  }
}
export const formatValue = (...args: Parameters<typeof splitValue>) => splitValue(...args).join(' ').trim()

/** 2 h 05 */
export function formatDuration(seconds: number) {
  const minutes = Math.round(seconds / 60)
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

const utc = (lang: Lang, options: Intl.DateTimeFormatOptions, time: number) =>
  new Intl.DateTimeFormat(LOCALES[lang], { ...options, timeZone: 'UTC' }).format(time)
export const formatDate = (date: string, lang: Lang) => utc(lang, { day: 'numeric', month: 'long' }, Date.parse(date))
export const monthName = (month: number, lang: Lang) => utc(lang, { month: 'long' }, Date.UTC(2024, month, 1))
/** Monday is 0. 1 January 2024 was a Monday. */
export const weekdayName = (day: number, lang: Lang) => utc(lang, { weekday: 'long' }, Date.UTC(2024, 0, 1 + day))

type AwardText = Record<AwardId, [title: string, reason: (a: AwardFacts, units?: Units) => string]>

const n = (lang: Lang) => (value: number, digits?: number) => formatNumber(value, lang, digits)
const percent = (share: number) => Math.round(share * 100)
const en$ = n('en')
const pt$ = n('pt')

const enSports: Record<Sport, string> = {
  run: 'Running', indoorRun: 'Virtual running', ride: 'Cycling', indoorRide: 'Indoor cycling', eride: 'E-biking', swim: 'Swimming',
  walk: 'Walking & hiking', snow: 'Snow sports', water: 'Water sports', gym: 'Gym', court: 'Ball & racket', other: 'Other',
}
const ptSports: Record<Sport, string> = {
  run: 'Corrida', indoorRun: 'Corrida virtual', ride: 'Ciclismo', indoorRide: 'Ciclismo indoor', eride: 'Bicicleta elétrica', swim: 'Natação',
  walk: 'Caminhada', snow: 'Desportos de neve', water: 'Desportos aquáticos', gym: 'Ginásio', court: 'Bola e raquete', other: 'Outros',
}
const enUnits: Record<Unit, string> = { time: 'Time moving', distance: 'Distance', climb: 'Climbing', days: 'Active days', count: 'Activities' }
const ptUnits: Record<Unit, string> = { time: 'Tempo em movimento', distance: 'Distância', climb: 'Desnível', days: 'Dias ativos', count: 'Atividades' }

const enAwards: AwardText = {
  earlyBird: ['Early Bird', (a) => `${en$(a.value)} starts before 7 am`],
  nightOwl: ['Night Owl', (a) => `${en$(a.value)} starts after 9 pm`],
  weekendWarrior: ['Weekend Warrior', (a) => `${percent(a.value)}% of activities on a weekend`],
  lunchBreaker: ['Lunch Breaker', (a) => `${en$(a.value)} weekday lunch workouts`],
  globetrotter: ['Globetrotter', (a, units = 'km') => `Active ${formatValue('distance', a.value * 1000, 'en', units)} from the usual spots`],
  soleSpecialist: ['Sole Specialist', (a) => `The only one doing ${enSports[a.sport!].toLowerCase()}`],
  crowdFavourite: ['Crowd Favourite', (a) => `${en$(a.value)} kudos received`],
  allRounder: ['All-Rounder', (a) => `${en$(a.value)} different sports`],
  longHauler: ['Long Hauler', (a) => `${en$(a.value / 3600, 1)} hours in one go`],
  sofaSpecialist: ['Sofa Specialist', (a) => (a.value ? `Only ${en$(a.value)} active ${a.value === 1 ? 'day' : 'days'} all year` : 'A full year of recovery')],
  hibernator: ['Hibernator', (a) => `${en$(a.value)} days off in a row`],
  creativeAccountant: ['Creative Accountant', (a) => `${en$(a.value)} activities typed in by hand`],
  teamEngine: ['Team Engine', (a, units = 'km') => `Added ${formatValue(a.unit!, a.value, 'en', units)}${{ time: ' of moving', distance: '', climb: ' of climbing', days: '', count: ' activities' }[a.unit!]} to the team total`],
  freshLegs: ['Fresh Legs', () => 'Fully rested for next year'],
}

// Titles avoid words that change with the person's gender.
const ptAwards: AwardText = {
  earlyBird: ['Canta o Galo', (a) => `${pt$(a.value)} treinos antes das 7h`],
  nightOwl: ['Coruja', (a) => `${pt$(a.value)} treinos depois das 21h`],
  weekendWarrior: ['Força de Sábado', (a) => `${percent(a.value)}% das atividades ao fim de semana`],
  lunchBreaker: ['Almoço Fica para Depois', (a) => `${pt$(a.value)} treinos à hora de almoço`],
  globetrotter: ['Volta ao Mundo', (a, units = 'km') => `Em movimento a ${formatValue('distance', a.value * 1000, 'pt', units)} dos sítios do costume`],
  soleSpecialist: ['Espécie Única', (a) => `Mais ninguém fez ${ptSports[a.sport!].toLowerCase()}`],
  crowdFavourite: ['Preferência do Público', (a) => `${pt$(a.value)} kudos recebidos`],
  allRounder: ['Pau para Toda a Obra', (a) => `${pt$(a.value)} desportos diferentes`],
  longHauler: ['Pilhas Infinitas', (a) => `${pt$(a.value / 3600, 1)} horas de uma só vez`],
  sofaSpecialist: ['Especialista em Sofá', (a) => (a.value ? `Só ${pt$(a.value)} ${a.value === 1 ? 'dia ativo' : 'dias ativos'} no ano inteiro` : 'Um ano inteiro de recuperação')],
  hibernator: ['Modo Hibernação', (a) => `${pt$(a.value)} dias seguidos de descanso`],
  creativeAccountant: ['Contabilidade Criativa', (a) => `${pt$(a.value)} atividades inseridas à mão`],
  teamEngine: ['Motor da Equipa', (a, units = 'km') => `Somou ${formatValue(a.unit!, a.value, 'pt', units)}${{ time: ' em movimento', distance: '', climb: ' de desnível', days: '', count: ' atividades' }[a.unit!]} ao total da equipa`],
  freshLegs: ['Pernas Frescas', () => 'Energia toda guardada para o próximo ano'],
}

const en = {
  tagline: 'Your year in sport, as a recap you can share.',
  sports: enSports,
  units: enUnits,
  streak: 'Longest streak',
  awards: enAwards,
  offTheGrid: 'Off the grid',
  days: (count: number): string => (count === 1 ? 'day' : 'days'),
  hour: (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`,
  demo: { solo: 'Solo recap', party: 'Team recap', note: 'These athletes are made up.' },
  slides: {
    intro: ['Your year', 'in sport'],
    teamIntro: ['Our year', 'in sport'],
    soFar: 'So far',
    moving: 'You kept moving for',
    hours: (n: number): string => (n === 1 ? 'hour' : 'hours'),
    sports: 'What you did',
    calendar: 'Active days',
    streak: (days: number, from: string, to: string) => `Longest streak: ${days} ${days === 1 ? 'day' : 'days'}, ${from} to ${to}`,
    month: 'Biggest month',
    day: 'Favourite day',
    hour: 'Rush hour',
    longest: 'Longest outing',
    kudos: 'Crowd pleaser',
    places: 'Away from home turf',
    trip: (away: string, count: number) => `${away} away, ${count} ${count === 1 ? 'activity' : 'activities'}`,
    summary: 'That was your year',
    empty: ['A whole year', 'of rest'],
    emptyLine: 'Nothing recorded. Next year is all yours.',
    team: 'The team',
    awards: 'Awards',
    duo: 'Best duo',
    duoLine: 'times out together',
    together: 'Together',
    manual: (percent: number) => `${percent}% by hand`,
  },
  player: {
    next: 'Next slide',
    previous: 'Previous slide',
    pause: 'Pause',
    play: 'Play',
    skip: 'Go to video',
    replay: 'Watch again',
    units: 'Distances in',
    makeTitle: 'Make it a video',
    slideOf: (i: number, total: number) => `Slide ${i} of ${total}`,
  },
  export: {
    working: { video: 'Making your video. Keep this screen open.', images: 'Making your images. Keep this screen open.' },
    cancel: 'Cancel',
    share: 'Share',
    saveVideo: 'Save video',
    saveImage: (i: number) => `Save image ${i}`,
    failed: 'That didn’t work. Keep the app open while it renders, then try again.',
    unsupported: 'This browser can’t make videos, so you’ll get images instead.',
    make: { video: 'Make video', images: 'Make images' },
    auto: (seconds: number) => `A ${seconds}-second highlight, picked for you.`,
    choose: 'Choose slides',
    automatic: 'Back to automatic',
    chosen: (count: number, seconds: number, max: number) => `${count} chosen, ${seconds} seconds. Up to ${max} slides fit.`,
  },
}

const pt: typeof en = {
  tagline: 'O teu ano de desporto, num resumo para partilhar.',
  sports: ptSports,
  units: ptUnits,
  streak: 'Maior sequência',
  awards: ptAwards,
  offTheGrid: 'Fora do mapa',
  days: (count) => (count === 1 ? 'dia' : 'dias'),
  hour: (h) => `${h}h`,
  demo: { solo: 'Resumo individual', party: 'Resumo de equipa', note: 'Estes atletas são inventados.' },
  slides: {
    intro: ['O teu ano', 'de desporto'],
    teamIntro: ['O nosso ano', 'de desporto'],
    soFar: 'Até agora',
    moving: 'Estiveste em movimento',
    hours: (n) => (n === 1 ? 'hora' : 'horas'),
    sports: 'O que fizeste',
    calendar: 'Dias ativos',
    streak: (days, from, to) => `Maior sequência: ${days} ${days === 1 ? 'dia' : 'dias'}, ${from} a ${to}`,
    month: 'O teu maior mês',
    day: 'Dia favorito',
    hour: 'Hora de ponta',
    longest: 'A mais longa',
    kudos: 'A favorita do público',
    places: 'Longe do costume',
    trip: (away, count) => `A ${away}, ${count} ${count === 1 ? 'atividade' : 'atividades'}`,
    summary: 'E foi assim o teu ano',
    empty: ['Um ano inteiro', 'de descanso'],
    emptyLine: 'Nada registado. O próximo ano é todo teu.',
    team: 'A equipa',
    awards: 'Prémios',
    duo: 'Melhor dupla',
    duoLine: 'vezes em conjunto',
    together: 'Em conjunto',
    manual: (percent) => `${percent}% à mão`,
  },
  player: {
    next: 'Slide seguinte',
    previous: 'Slide anterior',
    pause: 'Pausa',
    play: 'Continuar',
    skip: 'Ir para o vídeo',
    replay: 'Ver outra vez',
    units: 'Distâncias em',
    makeTitle: 'Transforma em vídeo',
    slideOf: (i, total) => `Slide ${i} de ${total}`,
  },
  export: {
    working: { video: 'A criar o teu vídeo. Mantém este ecrã aberto.', images: 'A criar as tuas imagens. Mantém este ecrã aberto.' },
    cancel: 'Cancelar',
    share: 'Partilhar',
    saveVideo: 'Guardar vídeo',
    saveImage: (i) => `Guardar imagem ${i}`,
    failed: 'Não resultou. Mantém a app aberta enquanto o vídeo é criado e tenta outra vez.',
    unsupported: 'Este browser não consegue criar vídeos, por isso vais receber imagens.',
    make: { video: 'Criar vídeo', images: 'Criar imagens' },
    auto: (seconds) => `Os melhores momentos em ${seconds} segundos, escolhidos por nós.`,
    choose: 'Escolher slides',
    automatic: 'Voltar ao automático',
    chosen: (count, seconds, max) => `${count} escolhidos, ${seconds} segundos. Cabem até ${max} slides.`,
  },
}

export const messages = { en, pt }

export function formatPlace({ town, country }: Place, lang: Lang) {
  if (!country) return messages[lang].offTheGrid
  const name = new Intl.DisplayNames(LOCALES[lang], { type: 'region' }).of(country) ?? country
  return town ? `${town[lang]}, ${name}` : name
}
