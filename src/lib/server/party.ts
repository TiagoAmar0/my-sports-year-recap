import { randomInt } from 'node:crypto'
import { RECAP_YEAR } from '@/lib/config'
import type { Member } from '@/lib/stats/awards'
import { buildPartyRecap, uniqueNames, type PartyRecap } from '@/lib/stats/party'
import { placeName } from '@/lib/stats/placeName'
import { db } from './db'
import { loadYear } from './users'

export const PARTY_MAX = 10
/** Without letters and digits that look alike. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export type PartyMember = { bib: number; name: string; state: 'ready' | 'importing' | 'failed' }
export type Party = { code: string; year: number; started: boolean; built: boolean; members: PartyMember[]; /** Bib numbers. Null when the person asking isn't in the party. */ me: number | null; host: number | null }
/** `missing`: people whose year couldn't be read this time. */
export type SavedRecap = { recap: PartyRecap; missing: string[] }

/** What people type, or null when it can't be a code. */
export function cleanCode(value: string) {
  const code = value.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return code.length === 6 ? code : null
}

export async function getParty(code: string, userId: string | null): Promise<Party | null> {
  const sql = db()
  const [party] = await sql`select code, year, started, recap is not null as built from parties where code = ${code}`
  if (!party) return null
  const rows = await sql<{ id: string; bib: number; name: string; surname: string; import_failed: boolean; ready: boolean }[]>`
    select m.user_id::text as id, m.bib, u.name, u.surname, m.import_failed, exists (select from imports i where i.user_id = m.user_id and i.year = ${party.year}) as ready
    from party_members m join users u on u.id = m.user_id where m.code = ${code} order by m.consented_at, m.bib`
  const names = uniqueNames(rows)
  return {
    code, year: party.year, started: party.started, built: party.built,
    members: rows.map((r, i) => ({ bib: r.bib, name: names[i], state: r.ready ? 'ready' : r.import_failed ? 'failed' : 'importing' })),
    me: rows.find((r) => r.id === userId)?.bib ?? null,
    host: rows[0]?.bib ?? null,
  }
}

export async function myParties(userId: string) {
  const parties = await db()<{ code: string; year: number; people: Parameters<typeof uniqueNames>[0] }[]>`
    select p.code, p.year, (select json_agg(json_build_object('name', u.name, 'surname', u.surname, 'bib', o.bib) order by o.bib) from party_members o join users u on u.id = o.user_id where o.code = p.code) as people
    from parties p join party_members m on m.code = p.code where m.user_id = ${userId} order by p.created_at desc`
  return parties.map(({ people, ...party }) => ({ ...party, names: uniqueNames(people).join(', ') }))
}

/** Opens a party with this person as host. */
export async function createParty(userId: string) {
  const sql = db()
  for (;;) {
    const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
    const [made] = await sql`insert into parties (code, year) values (${code}, ${RECAP_YEAR}) on conflict do nothing returning code`
    if (!made) continue
    await joinParty(code, userId)
    return code
  }
}

export const joinParty = (code: string, userId: string) =>
  db().begin(async (sql): Promise<'joined' | 'gone' | 'started' | 'full'> => {
    // Locked, so two people can't take the last place or the same bib.
    const [party] = await sql`select started from parties where code = ${code} for update`
    if (!party) return 'gone'
    const members = await sql`select user_id::text as id, bib from party_members where code = ${code}`
    if (members.some((m) => m.id === userId)) return 'joined'
    if (party.started) return 'started'
    const bib = Array.from({ length: PARTY_MAX }, (_, i) => i + 1).find((n) => !members.some((m) => m.bib === n))
    if (!bib) return 'full'
    await sql`insert into party_members (code, user_id, bib) values (${code}, ${userId}, ${bib})`
    return 'joined'
  })

export async function leaveParty(code: string, userId: string) {
  const sql = db()
  await sql`delete from party_members where code = ${code} and user_id = ${userId}`
  await sql`delete from parties p where code = ${code} and not exists (select from party_members m where m.code = p.code)`
}

/** Things only the host may do. Checked in the same query, so a stale screen can't act for someone who is no longer host. */
const hostOnly = (code: string, userId: string) => db()`(select user_id from party_members where code = ${code} order by consented_at, bib limit 1) = ${userId}`

export const removeMember = (code: string, userId: string, bib: number) =>
  db()`delete from party_members where code = ${code} and bib = ${bib} and user_id <> ${userId} and ${hostOnly(code, userId)}`

export const deleteParty = (code: string, userId: string) => db()`delete from parties where code = ${code} and ${hostOnly(code, userId)}`

export const startParty = (code: string, userId: string) => db()`
  update parties p set started = true, recap = null, version = version + 1 where code = ${code} and not started and ${hostOnly(code, userId)}
    and 2 <= (select count(*) from party_members m join imports i on i.user_id = m.user_id and i.year = p.year where m.code = p.code)`

export const reopenParty = (code: string, userId: string) =>
  db()`update parties set started = false, recap = null, version = version + 1 where code = ${code} and ${hostOnly(code, userId)}`

/** Any member can ask for the latest numbers. */
export const refreshParty = (code: string, userId: string) => db()`
  update parties set recap = null, version = version + 1 where code = ${code} and exists (select from party_members where code = ${code} and user_id = ${userId})`

export async function savedRecap(code: string): Promise<SavedRecap | null> {
  const [party] = await db()`select recap from parties where code = ${code}`
  if (party?.recap && !party.recap.recap.joint) {
    // Made before 31 December 2026, in a shape the slides no longer read. Those last two days at most, so this can go after that.
    await db()`update parties set recap = null, version = version + 1 where code = ${code}`
    return null
  }
  return party?.recap ?? null
}

/**
 * Builds the team recap once, however many phones ask at the same time. 'busy': another request is on it.
 * Three people at a time, to stay well inside Strava's limits.
 */
export async function buildRecap(code: string): Promise<'built' | 'busy' | 'failed'> {
  const sql = db()
  const [party] = await sql`
    update parties set building_at = now() where code = ${code} and started and recap is null and (building_at is null or building_at < now() - interval '5 minutes')
    returning year`
  if (!party) return (await savedRecap(code)) ? 'built' : 'busy'
  try {
    // Someone may leave, or get a newer copy, while we work. Then the version has moved on and we start over.
    for (let attempt = 0; attempt < 3; attempt++) {
      const [{ version }] = await sql`select version from parties where code = ${code}`
      const people = await sql<{ id: string; bib: number; name: string; surname: string }[]>`select m.user_id::text as id, m.bib, u.name, u.surname from party_members m join users u on u.id = m.user_id where m.code = ${code} order by m.bib`
      const names = uniqueNames(people)
      const members: Member[] = []
      const missing: string[] = []
      for (let from = 0; from < people.length; from += 3) {
        await Promise.all(people.slice(from, from + 3).map(async ({ id, bib }, i) => {
          const name = names[from + i]
          try {
            // Everyone in the party receives this recap, so it carries bib numbers and no Strava ids.
            members.push({ id: String(bib), name, bib, activities: await loadYear(id, party.year) })
          } catch (error) {
            console.error('Left out of the team recap', error)
            missing.push(name)
          }
        }))
      }
      if (members.length < 2) return 'failed'
      members.sort((a, b) => a.bib - b.bib)
      const saved: SavedRecap = { recap: buildPartyRecap(members, party.year, new Date(), placeName), missing }
      const { count } = await sql`update parties set recap = ${sql.json(saved)} where code = ${code} and version = ${version}`
      if (count) return 'built'
    }
    return 'failed'
  } finally {
    await sql`update parties set building_at = null where code = ${code}`
  }
}

/** Reads this person's year for the lobby. */
export async function importFor(party: Party, userId: string) {
  const mark = (failed: boolean) => db()`update party_members set import_failed = ${failed} where code = ${party.code} and user_id = ${userId}`
  try {
    await loadYear(userId, party.year)
    await mark(false)
  } catch (error) {
    await mark(true)
    throw error
  }
}
