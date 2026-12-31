import { RECAP_YEAR } from '@/lib/config'
import type { Distance } from '@/lib/strava/bests'
import type { AwardFacts, AwardId } from '@/lib/stats/awards'
import type { PersonaId } from '@/lib/stats/fun'
import type { Garmin } from '@/lib/stats/individual'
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

/** 47:36 or 3:45:12, the way race results are written. */
export function formatClock(seconds: number) {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60].map((v) => String(v).padStart(2, '0'))
  return h === '00' ? `${Number(m)}:${s}` : `${Number(h)}:${m}:${s}`
}

const utc = (lang: Lang, options: Intl.DateTimeFormatOptions, time: number) =>
  new Intl.DateTimeFormat(LOCALES[lang], { ...options, timeZone: 'UTC' }).format(time)
export const formatDate = (date: string, lang: Lang) => utc(lang, { day: 'numeric', month: 'long' }, Date.parse(date))
export const monthName = (month: number, lang: Lang) => utc(lang, { month: 'long' }, Date.UTC(2024, month, 1))
/** Monday is 0. 1 January 2024 was a Monday. */
export const weekdayName = (day: number, lang: Lang) => utc(lang, { weekday: 'long' }, Date.UTC(2024, 0, 1 + day))

type AwardText = Record<AwardId, [title: string, reason: (a: AwardFacts, units?: Units) => string]>

/** Two lines for a poster, and why. */
type PersonaText = Record<PersonaId, [lines: string[], reason: (value: number, units: Units) => string]>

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
  bibCollector: ['Bib Collection', (a) => `${en$(a.value)} races in one year`],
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
  bibCollector: ['Coleção de Dorsais', (a) => `${pt$(a.value)} provas num ano`],
  longHauler: ['Pilhas Infinitas', (a) => `${pt$(a.value / 3600, 1)} horas de uma só vez`],
  sofaSpecialist: ['Especialista em Sofá', (a) => (a.value ? `Só ${pt$(a.value)} ${a.value === 1 ? 'dia ativo' : 'dias ativos'} no ano inteiro` : 'Um ano inteiro de recuperação')],
  hibernator: ['Modo Hibernação', (a) => `${pt$(a.value)} dias seguidos de descanso`],
  creativeAccountant: ['Contabilidade Criativa', (a) => `${pt$(a.value)} atividades inseridas à mão`],
  teamEngine: ['Motor da Equipa', (a, units = 'km') => `Somou ${formatValue(a.unit!, a.value, 'pt', units)}${{ time: ' em movimento', distance: '', climb: ' de desnível', days: '', count: ' atividades' }[a.unit!]} ao total da equipa`],
  freshLegs: ['Pernas Frescas', () => 'Energia toda guardada para o próximo ano'],
}

/** Climbing per distance: metres per km, or feet per mile. */
const steep = (value: number, units: Units, lang: Lang) => (units === 'km' ? `${formatNumber(value, lang)} m` : `${formatNumber(value * 5.28, lang)} ft`)

const enPersonas: PersonaText = {
  goat: [['Mountain', 'goat'], (v, units) => `${steep(v, units, 'en')} of climbing for every ${units === 'km' ? 'km' : 'mile'}`],
  diesel: [['Diesel', 'engine'], (v) => `${en$(v)} minutes per outing on average`],
  clock: [['Swiss', 'watch'], (v) => `Out there on ${en$(v)} different days`],
  alarm: [['Human', 'alarm clock'], (v) => `${percent(v)}% of outings started before 7 am`],
  owl: [['Night', 'owl'], (v) => `${percent(v)}% of outings started after 9 pm`],
  swissKnife: [['Swiss army', 'knife'], (v) => `${en$(v)} different ${v === 1 ? 'sport' : 'sports'}`],
  bibs: [['Bib', 'collection'], (v) => `${en$(v)} ${v === 1 ? 'race' : 'races'} in one year`],
  records: [['Record', 'hunt'], (v) => `${en$(v)} personal ${v === 1 ? 'record' : 'records'} on segments`],
  passport: [['Full', 'passport'], (v) => `Active in ${en$(v)} ${v === 1 ? 'place' : 'places'} far from the usual`],
  round: [['Round', 'numbers'], (v) => `${percent(v)}% of activities stop right on a full km`],
}
const ptPersonas: PersonaText = {
  goat: [['Cabra', 'montesa'], (v, units) => `${steep(v, units, 'pt')} de desnível por cada ${units === 'km' ? 'km' : 'milha'}`],
  diesel: [['Motor', 'diesel'], (v) => `${pt$(v)} minutos por saída, em média`],
  clock: [['Relógio', 'suíço'], (v) => `Em ação em ${pt$(v)} dias diferentes`],
  alarm: [['Despertador', 'humano'], (v) => `${percent(v)}% das saídas antes das 7h`],
  owl: [['Coruja'], (v) => `${percent(v)}% das saídas depois das 21h`],
  swissKnife: [['Canivete', 'suíço'], (v) => `${pt$(v)} ${v === 1 ? 'desporto' : 'desportos diferentes'}`],
  bibs: [['Coleção', 'de dorsais'], (v) => `${pt$(v)} ${v === 1 ? 'prova' : 'provas'} num ano`],
  records: [['Caça', 'recordes'], (v) => `${pt$(v)} ${v === 1 ? 'recorde pessoal' : 'recordes pessoais'} em segmentos`],
  passport: [['Passaporte', 'cheio'], (v) => `Em ação em ${pt$(v)} ${v === 1 ? 'sítio' : 'sítios'} longe do costume`],
  round: [['Caça números', 'redondos'], (v) => `${percent(v)}% das atividades param mesmo num km certo`],
}

const enDistances: Record<Distance, string> = { '10k': '10 km', half: 'Half marathon', marathon: 'Marathon', '50k': '50 km' }
const ptDistances: Record<Distance, string> = { '10k': '10 km', half: 'Meia maratona', marathon: 'Maratona', '50k': '50 km' }

const en = {
  distances: enDistances,
  personas: enPersonas,
  garmin: (devices: string) => `Includes data from ${devices}`,
  garminDevices: 'Garmin devices',
  home: {
    open: 'Open my recap',
    demo: 'See an example first',
    before: 'Before you connect',
    points: [
      `We read your ${RECAP_YEAR} activities through Strava: sport, date, time, distance, climbing, height, kudos, records, races, best running times, title, place, route and device. We also read your name.`,
      'Activities only you can see count in your totals. They are never singled out, and we don’t store their titles or places.',
      'We keep a copy for two days at most, then delete it. Nobody else sees your recap unless you share it or join a team.',
      'You can delete everything at any time, at the end of your recap or by removing the app in your Strava settings. We confirm when it’s done.',
    ],
    privacy: 'Privacy and contact',
  },
  notices: {
    denied: 'You didn’t give access on Strava, so there is no recap to show. You can try again.',
    scope: 'We need permission to view your activities. Try again and leave that box ticked on Strava.',
    invite: 'This recap is for friends only. Ask one of them for their invite link, open it and connect again.',
    full: 'The group is full. Strava lets this app connect 10 people at most.',
    browser: 'This browser lost your sign-in. If you came from another app, open this page in Safari or Chrome and connect again.',
    busy: 'Too many attempts. Wait 15 minutes and try again.',
    failed: 'We couldn’t reach Strava. Try again in a few minutes.',
    revoked: 'Our access to your Strava was removed, so we deleted your data. Connect again to see your recap.',
    deleted: 'Done. We deleted all your data and removed our access to your Strava.',
    partyGone: 'There is no team with that code. Check it and try again.',
    partyLeft: 'You left the team. Your data is out of its recap.',
    partyDeleted: 'The team and its recap are gone.',
    deletedOnly: 'We deleted all your data. Strava didn’t answer when we removed our access, so check My Apps in your Strava settings.',
  },
  party: {
    open: 'Recap with friends',
    title: 'Team recap',
    intro: 'Put your years together: hours, distance, races and what you did side by side.',
    code: 'Team code',
    enter: 'Open',
    mine: 'Your teams',
    create: 'Start a team',
    createLine: 'You get a code to share. Up to 10 people can join.',
    connect: 'Connect your Strava to start or join a team.',
    invited: 'You’re invited',
    sharedTitle: 'What the team will see',
    shared: [
      'Your first name (with letters of your surname if someone has the same one), hours, active days, climbing, distance in each sport, best running times, number of races and awards, some of them teasing.',
      'The towns of your furthest trips, and how often some of you were out together. Never your routes, titles or usual places.',
      'Activities only you can see count in the totals, but are never singled out.',
      'Any member can save and post the team video. It shows what each person added to the totals, but no teasing.',
      'You can leave at any time, and your data leaves the recap with you. A video someone already saved can’t be taken back.',
    ],
    agreeJoin: 'I agree, join',
    agreeCreate: 'I agree, start a team',
    lobby: 'Starting line',
    waiting: 'Waiting for the host to start.',
    share: 'Share the link',
    shareText: 'Join our year in sport recap:',
    states: { ready: 'Ready', importing: 'Getting their year', failed: 'Didn’t work' },
    host: 'Host',
    you: 'You',
    retry: 'Try my import again',
    start: 'Start',
    needTwo: 'You need at least 2 people ready to start.',
    someNotReady: 'Not everyone is ready. You can start anyway, and we’ll try to include them.',
    remove: (name: string) => `Remove ${name}`,
    removeShort: 'Remove',
    again: 'Try again',
    leave: 'Leave the team',
    leaveLine: 'Your data leaves the team recap. The others make a new one without you.',
    leaveNow: 'Leave now',
    destroy: 'Delete the team',
    destroyLine: 'This deletes the team and its recap for everyone.',
    destroyNow: 'Delete for everyone',
    reopen: 'Reopen so more people can join',
    building: 'Lining everyone up',
    buildingLine: 'We’re putting your years together. This can take a minute.',
    failed: 'We couldn’t put the team recap together. Try again in a few minutes.',
    missing: (names: string) => `Without ${names}: we couldn’t read their Strava this time. Refresh to try again.`,
    refresh: 'Refresh the recap',
    started: 'This team has already started. Ask the host to reopen it.',
    full: 'This team is full. It has 10 people.',
    offline: 'No connection. Trying again.',
  },
  account: {
    loading: 'Getting your year from Strava',
    loadingLine: 'This can take a few seconds.',
    failedTitle: 'We couldn’t get your year',
    retry: 'Try again',
    invite: 'Invite a friend',
    inviteText: 'Make your own year in sport recap:',
    copied: 'Link copied',
    remove: 'Delete my data',
    removeLine: 'This deletes everything we have about you and removes our access to your Strava. Your activities on Strava stay as they are.',
    removeNow: 'Delete everything',
  },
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
    bests: 'Best times',
    personal: 'Personal best',
    segments: (count: number) => `${en$(count)} personal ${count === 1 ? 'record' : 'records'} on segments`,
    races: 'Race days',
    raceCount: (count: number): string => (count === 1 ? 'race' : 'races'),
    compare: 'To put it in perspective',
    everests: (count: number) => `${count === 1 ? 'Everest' : 'Everests'} climbed`,
    reach: 'As far as you’d get from Lisbon',
    matches: (count: number) => `football ${count === 1 ? 'match' : 'matches'}, back to back`,
    extremes: 'Going to extremes',
    early: 'Earliest start',
    late: 'Latest start',
    high: 'Highest point',
    rest: 'Longest stay on the sofa',
    range: (from: string, to: string) => (from === to ? from : `${from} to ${to}`),
    persona: 'Your type of athlete',
    places: 'Away from home turf',
    trip: (away: string, count: number) => `${away} away, ${count} ${count === 1 ? 'activity' : 'activities'}`,
    summary: 'That was your year',
    empty: ['A whole year', 'of rest'],
    emptyLine: 'Nothing recorded. Next year is all yours.',
    team: 'The team',
    awards: 'Awards',
    duo: 'Inseparable',
    duoLine: (count: number) => `${count === 1 ? 'time' : 'times'} out together`,
    together: 'It all adds up',
    teamMoving: 'Together we moved for',
    teamSports: 'What we did',
    everyHour: 'Every hour counts',
    joint: 'Side by side',
    jointRaces: (count: number, all: number) => `${count === 1 ? 'race' : 'races'} together${count < all ? `, out of the ${en$(all)} we did` : ''}`,
    teamRaces: (count: number) => `${count === 1 ? 'race' : 'races'} done by the team`,
    jointActivities: (count: number) => `${count === 1 ? 'activity' : 'activities'} with 2 or more of us`,
    jointEveryone: 'with the whole team',
    ready: (year: number) => ['Are we', 'ready for', `${year}?`],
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
    chosen: (count: number, seconds: number) => `${count} chosen, ${seconds} seconds.`,
  },
}

const pt: typeof en = {
  distances: ptDistances,
  personas: ptPersonas,
  garmin: (devices) => `Inclui dados de ${devices}`,
  garminDevices: 'dispositivos Garmin',
  home: {
    open: 'Abrir o meu resumo',
    demo: 'Ver um exemplo primeiro',
    before: 'Antes de ligares',
    points: [
      `Lemos as tuas atividades de ${RECAP_YEAR} através do Strava: desporto, data, duração, distância, desnível, altitude, kudos, recordes, provas, melhores tempos de corrida, título, local, percurso e dispositivo. Lemos também o teu nome.`,
      'As atividades que só tu podes ver contam para os totais. Nunca são destacadas, e não guardamos o título nem o local.',
      'Guardamos uma cópia durante dois dias, no máximo, e depois apagamos. Mais ninguém vê o teu resumo, a não ser que o partilhes ou entres numa equipa.',
      'Podes apagar tudo quando quiseres, no fim do resumo ou removendo a app nas definições do Strava. Confirmamos quando estiver feito.',
    ],
    privacy: 'Privacidade e contacto',
  },
  notices: {
    denied: 'Não deste acesso no Strava, por isso não há resumo para mostrar. Podes tentar outra vez.',
    scope: 'Precisamos de autorização para ver as tuas atividades. Tenta outra vez e deixa essa opção marcada no Strava.',
    invite: 'Este resumo é só para amigos. Pede a um deles o link de convite, abre-o e liga outra vez.',
    full: 'O grupo está cheio. O Strava só deixa esta app ligar 10 pessoas.',
    browser: 'Este browser perdeu o teu início de sessão. Se vieste de outra app, abre esta página no Safari ou no Chrome e liga outra vez.',
    busy: 'Demasiadas tentativas. Espera 15 minutos e tenta outra vez.',
    failed: 'Não conseguimos falar com o Strava. Tenta outra vez daqui a uns minutos.',
    revoked: 'O nosso acesso ao teu Strava foi removido, por isso apagámos os teus dados. Liga outra vez para veres o teu resumo.',
    deleted: 'Feito. Apagámos todos os teus dados e removemos o nosso acesso ao teu Strava.',
    partyGone: 'Não há nenhuma equipa com esse código. Confirma-o e tenta outra vez.',
    partyLeft: 'Saíste da equipa. Os teus dados já não estão no resumo.',
    partyDeleted: 'A equipa e o resumo foram apagados.',
    deletedOnly: 'Apagámos todos os teus dados. O Strava não respondeu quando removemos o nosso acesso, por isso confirma em “As minhas aplicações”, nas definições do Strava.',
  },
  party: {
    open: 'Resumo com amigos',
    title: 'Resumo de equipa',
    intro: 'Juntem os vossos anos: horas, quilómetros, provas e o que fizeram lado a lado.',
    code: 'Código da equipa',
    enter: 'Abrir',
    mine: 'As tuas equipas',
    create: 'Criar uma equipa',
    createLine: 'Recebes um código para partilhar. Podem entrar até 10 pessoas.',
    connect: 'Liga o teu Strava para criares ou entrares numa equipa.',
    invited: 'Tens um convite',
    sharedTitle: 'O que a equipa vai ver',
    shared: [
      'O teu primeiro nome (com letras do apelido, se alguém tiver o mesmo), horas, dias ativos, desnível, distância em cada desporto, melhores tempos de corrida, número de provas e prémios, alguns deles a brincar contigo.',
      'As localidades das tuas viagens mais longe, e quantas vezes alguns de vocês treinaram juntos. Nunca os percursos, os títulos nem os teus sítios do costume.',
      'As atividades que só tu podes ver contam para os totais, mas nunca são destacadas.',
      'Qualquer membro pode guardar e publicar o vídeo da equipa. Mostra o que cada pessoa somou aos totais, mas nenhuma brincadeira.',
      'Podes sair quando quiseres, e os teus dados saem do resumo contigo. Um vídeo que alguém já guardou não pode ser recuperado.',
    ],
    agreeJoin: 'Aceito, quero entrar',
    agreeCreate: 'Aceito, criar equipa',
    lobby: 'Linha de partida',
    waiting: 'À espera de que o anfitrião comece.',
    share: 'Partilhar o link',
    shareText: 'Entra no nosso resumo do ano de desporto:',
    states: { ready: 'Tudo pronto', importing: 'A buscar o ano', failed: 'Não resultou' },
    host: 'Anfitrião',
    you: 'Tu',
    retry: 'Tentar outra vez a minha importação',
    start: 'Começar',
    needTwo: 'São precisas pelo menos 2 pessoas prontas para começar.',
    someNotReady: 'Nem toda a gente está pronta. Podes começar na mesma, e tentamos incluir quem falta.',
    remove: (name) => `Remover ${name}`,
    removeShort: 'Remover',
    again: 'Tentar outra vez',
    leave: 'Sair da equipa',
    leaveLine: 'Os teus dados saem do resumo da equipa. Os outros ficam com um novo, sem ti.',
    leaveNow: 'Sair agora',
    destroy: 'Apagar a equipa',
    destroyLine: 'Isto apaga a equipa e o resumo para toda a gente.',
    destroyNow: 'Apagar para todos',
    reopen: 'Reabrir para entrar mais gente',
    building: 'Todos à linha de partida',
    buildingLine: 'Estamos a juntar os vossos anos. Pode demorar um minuto.',
    failed: 'Não conseguimos criar o resumo da equipa. Tenta outra vez daqui a uns minutos.',
    missing: (names) => `Sem ${names}: desta vez não conseguimos ler o Strava. Atualiza para tentar outra vez.`,
    refresh: 'Atualizar o resumo',
    started: 'Esta equipa já começou. Pede ao anfitrião para a reabrir.',
    full: 'Esta equipa está cheia. Já tem 10 pessoas.',
    offline: 'Sem ligação. A tentar outra vez.',
  },
  account: {
    loading: 'A buscar o teu ano ao Strava',
    loadingLine: 'Pode demorar uns segundos.',
    failedTitle: 'Não conseguimos buscar o teu ano',
    retry: 'Tentar outra vez',
    invite: 'Convidar um amigo',
    inviteText: 'Faz também o resumo do teu ano de desporto:',
    copied: 'Link copiado',
    remove: 'Apagar os meus dados',
    removeLine: 'Isto apaga tudo o que temos sobre ti e remove o nosso acesso ao teu Strava. As tuas atividades no Strava ficam como estão.',
    removeNow: 'Apagar tudo',
  },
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
    bests: 'Melhores tempos',
    personal: 'Recorde pessoal',
    segments: (count) => `${pt$(count)} ${count === 1 ? 'recorde pessoal' : 'recordes pessoais'} em segmentos`,
    races: 'Dias de prova',
    raceCount: (count) => (count === 1 ? 'prova' : 'provas'),
    compare: 'Para teres uma ideia',
    everests: (count) => `${count === 1 ? 'Everest subido' : 'Everestes subidos'}`,
    reach: 'Até onde chegavas a partir de Lisboa',
    matches: (count) => `${count === 1 ? 'jogo' : 'jogos'} de futebol${count === 1 ? '' : ' seguidos'}`,
    extremes: 'Os teus extremos',
    early: 'Saída mais madrugadora',
    late: 'Saída mais tardia',
    high: 'Ponto mais alto',
    rest: 'Maior folga no sofá',
    range: (from, to) => (from === to ? from : `${from} a ${to}`),
    persona: 'Que atleta és tu',
    places: 'Longe do costume',
    trip: (away, count) => `A ${away}, ${count} ${count === 1 ? 'atividade' : 'atividades'}`,
    summary: 'E foi assim o teu ano',
    empty: ['Um ano inteiro', 'de descanso'],
    emptyLine: 'Nada registado. O próximo ano é todo teu.',
    team: 'A equipa',
    awards: 'Prémios',
    duo: 'Dupla inseparável',
    duoLine: (count) => `${count === 1 ? 'vez' : 'vezes'} em conjunto`,
    together: 'Tudo somado',
    teamMoving: 'Em equipa, somámos',
    teamSports: 'O que fizemos',
    everyHour: 'Cada hora conta',
    joint: 'Lado a lado',
    jointRaces: (count, all) => `${count === 1 ? 'prova' : 'provas'} em conjunto${count < all ? `, das ${pt$(all)} que fizemos` : ''}`,
    teamRaces: (count) => `${count === 1 ? 'prova feita' : 'provas feitas'} pela equipa`,
    jointActivities: (count) => `${count === 1 ? 'atividade' : 'atividades'} com 2 ou mais de nós`,
    jointEveryone: 'com a equipa toda',
    ready: (year) => ['Estamos', 'prontos', `para ${year}?`],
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
    chosen: (count, seconds) => `${count} escolhidos, ${seconds} segundos.`,
  },
}

export const messages = { en, pt }

/** Garmin asks for "Garmin [device model]", and for Garmin to be named as one of several sources when it is. */
export function garminCredit(garmin: Garmin, lang: Lang) {
  if (!garmin) return null
  const devices = garmin.devices.join(', ')
  if (garmin.devices.length > 3) return messages[lang].garmin(messages[lang].garminDevices)
  return garmin.all ? devices : messages[lang].garmin(devices)
}

export function formatPlace({ town, country }: Place, lang: Lang) {
  if (!country) return messages[lang].offTheGrid
  const name = new Intl.DisplayNames(LOCALES[lang], { type: 'region' }).of(country) ?? country
  return town ? `${town[lang]}, ${name}` : name
}

/** Just the town, for a label on the map. */
export const shortPlace = (place: Place, lang: Lang) => place.town?.[lang] ?? formatPlace(place, lang)
