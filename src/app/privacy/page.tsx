import { Credits } from '@/components/Credits'
import { APP_NAME, RECAP_YEAR } from '@/lib/config'
import type { Lang } from '@/lib/i18n'
import { requestLang } from '@/lib/requestLang'

type Section = [title: string, ...paragraphs: string[]]

const text: Record<Lang, { title: string; contact: string; contactLine: string; back: string; places: string; sections: Section[] }> = {
  en: {
    title: 'Privacy',
    contact: 'Contact',
    contactLine: 'For questions, a copy of your data, or help deleting it, write to',
    back: 'Back to the start',
    places: 'Place names come from GeoNames (geonames.org), under the CC BY 4.0 licence.',
    sections: [
      ['Who runs this', `${APP_NAME} is a personal project for a small group of friends. It is not made, sponsored or approved by Strava or Garmin. The person who runs it decides how your data is used, and you can reach them at the address below.`],
      ['What we collect', `When you connect, Strava sends us your athlete number, your name and your ${RECAP_YEAR} activities: sport, date, time, distance, climbing, highest point, kudos, records on segments, whether it was a race, title, start point, route and recording device. For up to 12 runs we also read the times for each stretch, to find your best times. We keep only those best times.`, 'Of activities only you can see, we store sport, date, times, distance, climbing and device, so your totals are right. We don’t store their title, place, route, height, records or times, or whether they were a race. Of other activities, we only store routes far from your usual places.', 'We use one cookie to connect you to Strava and one to keep you signed in. There is no advertising and no tracking.'],
      ['Why, and on what basis', 'Only to make your recap, and only because you agreed by connecting your Strava. We don’t sell your data, use it for advertising or give it to artificial intelligence tools.'],
      ['How long we keep it', 'Your activities: two days at most. After that we fetch them again when you open your recap.', 'Your name, athlete number and the encrypted keys that let us read your Strava: until you delete them, remove our access on Strava, or don’t use the app for 90 days.', 'Videos and images are made on your phone and never sent to us.'],
      ['Teams', 'If you agree to join a team, its members see your first name (with letters of your surname if someone has the same one), hours, distance in each sport, active days, climbing, best times, number of races, awards, how often some of you were out together and the towns of your furthest trips, and can save a video. Your routes, titles and usual places are never shared. When you leave, or delete your data, the team recap is deleted and made again without you.', 'A team recap is kept no longer than the activities behind it.'],
      ['Who else handles it', 'Vercel runs the site and Supabase stores the data, both on servers in the European Union. Like most hosting services, Vercel keeps short-lived technical logs that include your IP address.', 'Strava can see how this app uses its service and may use that usage data for its own purposes, as its privacy policy explains.'],
      ['Your rights', 'You can withdraw your consent and delete everything with “Delete my data”, at the end of your recap. We confirm on screen when it’s done. Removing the app under My Apps in your Strava settings has the same effect.', 'You can also ask for a copy of your data or a correction, and complain to your data protection authority.', 'You need to be at least 13 to use this app.'],
    ],
  },
  pt: {
    title: 'Privacidade',
    contact: 'Contacto',
    contactLine: 'Para perguntas, uma cópia dos teus dados ou ajuda para os apagar, escreve para',
    back: 'Voltar ao início',
    places: 'Os nomes dos locais vêm do GeoNames (geonames.org), com a licença CC BY 4.0.',
    sections: [
      ['Quem gere isto', `${APP_NAME} é um projeto pessoal para um pequeno grupo de amigos. Não é feito, patrocinado nem aprovado pelo Strava ou pela Garmin. Quem gere a app decide como os teus dados são usados, e podes falar com essa pessoa através do contacto abaixo.`],
      ['O que recolhemos', `Quando ligas a tua conta, o Strava envia-nos o teu número de atleta, o teu nome e as tuas atividades de ${RECAP_YEAR}: desporto, data, duração, distância, desnível, ponto mais alto, kudos, recordes em segmentos, se foi uma prova, título, ponto de partida, percurso e dispositivo usado. Em 12 corridas, no máximo, lemos também os tempos de cada troço, para encontrar os teus melhores tempos. Só guardamos esses melhores tempos.`, 'Das atividades que só tu podes ver, guardamos o desporto, a data, os tempos, a distância, o desnível e o dispositivo, para os teus totais baterem certo. Não guardamos o título, o local, o percurso, a altitude, os recordes, os melhores tempos nem se foram provas. Das outras, só guardamos percursos longe dos teus sítios do costume.', 'Usamos um cookie para te ligar ao Strava e outro para manter a tua sessão. Não há publicidade nem rastreio.'],
      ['Para quê, e com que base', 'Só para fazer o teu resumo, e só porque aceitaste ao ligar o teu Strava. Não vendemos os teus dados, não os usamos para publicidade e não os damos a ferramentas de inteligência artificial.'],
      ['Durante quanto tempo', 'As tuas atividades: dois dias, no máximo. Depois disso, voltamos a buscá-las quando abres o resumo.', 'O teu nome, número de atleta e as chaves encriptadas que nos deixam ler o teu Strava: até os apagares, removeres o nosso acesso no Strava ou passares 90 dias sem usar a app.', 'Os vídeos e as imagens são criados no teu telemóvel e nunca nos são enviados.'],
      ['Equipas', 'Se aceitares entrar numa equipa, os membros veem o teu primeiro nome (com letras do apelido, se alguém tiver o mesmo), horas, distância em cada desporto, dias ativos, desnível, melhores tempos, número de provas, prémios, quantas vezes alguns de vocês treinaram juntos e as localidades das tuas viagens mais longe, e podem guardar um vídeo. Os teus percursos, títulos e sítios do costume nunca são partilhados. Quando sais, ou apagas os teus dados, o resumo da equipa é apagado e refeito sem ti.', 'O resumo da equipa não fica guardado mais tempo do que as atividades que lhe deram origem.'],
      ['Quem mais os trata', 'A Vercel aloja o site e a Supabase guarda os dados, ambas em servidores na União Europeia. Como a maioria dos serviços de alojamento, a Vercel guarda por pouco tempo registos técnicos com o teu endereço IP.', 'O Strava vê como esta app usa o seu serviço e pode usar esses dados de utilização para os seus próprios fins, como explica a sua política de privacidade.'],
      ['Os teus direitos', 'Podes retirar o consentimento e apagar tudo em “Apagar os meus dados”, no fim do resumo. Confirmamos no ecrã quando estiver feito. Remover a app em “As minhas aplicações”, nas definições do Strava, tem o mesmo efeito.', 'Podes também pedir uma cópia dos teus dados ou uma correção, e apresentar queixa à autoridade de proteção de dados (em Portugal, a CNPD).', 'Precisas de ter pelo menos 13 anos para usar esta app.'],
    ],
  },
}

export default async function Privacy() {
  const m = text[await requestLang()]
  const email = process.env.CONTACT_EMAIL
  const issues = 'https://github.com/TiagoAmar0/my-sports-year-recap/issues'
  return (
    <main className="mx-auto max-w-lg space-y-8 p-5 text-lg">
      <h1 className="font-display text-6xl font-black uppercase">{m.title}</h1>
      {m.sections.map(([title, ...paragraphs]) => (
        <section key={title} className="space-y-3 border-t-2 border-ink pt-3">
          <h2 className="font-display text-3xl font-black uppercase">{title}</h2>
          {paragraphs.map((p) => <p key={p}>{p}</p>)}
        </section>
      ))}
      <section className="space-y-3 border-t-2 border-ink pt-3">
        <h2 className="font-display text-3xl font-black uppercase">{m.contact}</h2>
        <p>{m.contactLine} <a className="font-semibold break-words underline" href={email ? `mailto:${email}` : issues}>{email ?? 'GitHub'}</a>.</p>
      </section>
      <p>{m.places}</p>
      <p><a className="inline-flex min-h-11 items-center font-semibold underline" href="/">{m.back}</a></p>
      <Credits />
    </main>
  )
}
