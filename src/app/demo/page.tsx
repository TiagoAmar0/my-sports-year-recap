import { RecapView } from '@/components/RecapView'
import { RECAP_YEAR } from '@/lib/config'
import { fakeAthletes, fakeDetail } from '@/lib/fixtures/athletes'
import { messages } from '@/lib/i18n'
import { requestLang } from '@/lib/requestLang'
import { buildRecap } from '@/lib/stats/individual'
import { buildPartyRecap } from '@/lib/stats/party'
import { placeName } from '@/lib/stats/placeName'
import { withBests } from '@/lib/strava/bests'
import { cleanActivities } from '@/lib/strava/clean'

/** Both recaps with made-up athletes: /demo and /demo?mode=party */
export default async function Demo({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const party = (await searchParams).mode === 'party'
  const m = messages[await requestLang()].demo
  const now = new Date()
  const members = await Promise.all(fakeAthletes(RECAP_YEAR).map(async ({ name, activities }, i) => {
    const past = activities.filter((a) => new Date(a.start_date) < now)
    const detail = async (id: number) => fakeDetail(past.find((a) => a.id === id)!)
    return { id: String(i), name, bib: i + 1, activities: await withBests(cleanActivities(past, RECAP_YEAR), detail) }
  }))
  const recap = party
    ? { party: buildPartyRecap(members, RECAP_YEAR, now, placeName) }
    : { recap: buildRecap(members[0].name, members[0].activities, RECAP_YEAR, now, placeName) }
  return (
    <RecapView key={String(party)} {...recap}>
      <p>
        {m.note} <a className="font-semibold underline" href={party ? '/demo' : '/demo?mode=party'}>{party ? m.solo : m.party}</a>
      </p>
    </RecapView>
  )
}
