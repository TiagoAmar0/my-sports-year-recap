'use server'

import { redirect } from 'next/navigation'
import { allow } from '@/lib/server/db'
import * as party from '@/lib/server/party'
import { currentUser } from '@/lib/server/users'

async function me() {
  const user = await currentUser()
  if (!user) redirect('/')
  return user.id
}

/** `code` reaches these from the browser, so every query checks membership or the host itself. */
const page = (code: string): never => redirect(`/party/${code}`)

export async function create() {
  const id = await me()
  if (!(await allow(`party:${id}`, 10, 24 * 60))) redirect('/party?notice=busy')
  page(await party.createParty(id))
}

export async function open(form: FormData) {
  const code = party.cleanCode(String(form.get('code') ?? ''))
  if (!code) redirect('/party?notice=partyGone')
  page(code)
}

export async function join(code: string) {
  const result = await party.joinParty(code, await me())
  if (result === 'gone') redirect('/party?notice=partyGone')
  page(code) // the page itself explains a full or started party
}

export async function leave(code: string) {
  await party.leaveParty(code, await me())
  redirect('/party?notice=partyLeft')
}

export async function remove(code: string, bib: number) {
  await party.removeMember(code, await me(), bib)
  page(code)
}

export async function start(code: string) {
  await party.startParty(code, await me())
  page(code)
}

export async function reopen(code: string) {
  await party.reopenParty(code, await me())
  page(code)
}

export async function refresh(code: string) {
  const id = await me()
  if (await allow(`refresh:${code}`, 6, 60)) await party.refreshParty(code, id)
  page(code)
}

export async function destroy(code: string) {
  await party.deleteParty(code, await me())
  redirect('/party?notice=partyDeleted')
}
