import { expect, test, type APIRequestContext, type Page } from '@playwright/test'

// One database for the whole file, and the first person in needs no invite, so the order matters.
test.describe.configure({ mode: 'serial' })

const FAKE = 'http://localhost:3101'
const MARTA = 101
const JOAO = 102
const sql = async (request: APIRequestContext, query: string) => (await request.post(`${FAKE}/test/sql`, { data: query, headers: { 'content-type': 'text/plain' } })).json()
const connect = async (page: Page, who: string, path = '/') => {
  await page.goto(path)
  await page.getByRole('link', { name: 'Connect with Strava' }).click()
  await page.getByRole('link', { name: who, exact: true }).click()
}
const playing = (page: Page, name: string) => expect(page.getByText(new RegExp(`^Slide 1 of .*${name}`))).toBeAttached()
const finish = (page: Page) => page.getByRole('button', { name: 'Go to video' }).click()
let invite = ''
let webhook = ''

test('pressing cancel on Strava explains what happened', async ({ page }) => {
  await connect(page, 'Cancel')
  await expect(page.getByRole('alert').first()).toContainText('didn’t give access')
})

test('the first person connects and sees their own year', async ({ page, request }) => {
  await connect(page, 'Marta')
  await playing(page, 'Marta')
  await page.screenshot({ path: 'test-results/recap.png' })
  await finish(page)
  await expect(page.getByRole('link', { name: 'View on Strava' })).toHaveAttribute('href', `https://www.strava.com/athletes/${MARTA}`)
  await expect(page.getByRole('img', { name: 'Powered by Strava' })).toBeVisible()
  await page.screenshot({ path: 'test-results/recap-end.png', fullPage: true })
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { (window as unknown as { copied: string }).copied = text } } })
  })
  await page.getByRole('button', { name: 'Invite a friend' }).click()
  await expect(page.getByText('Link copied')).toBeVisible()
  invite = new URL(await page.evaluate(() => (window as unknown as { copied: string }).copied)).search

  const [user] = await sql(request, `select access_token || refresh_token as secrets from users`)
  expect(user.secrets).not.toMatch(/access-|refresh-/)
  const [{ activities }] = await sql(request, `select activities from imports where user_id = ${MARTA}`)
  expect(activities.flatMap((a: { bests?: { distance: string }[] }) => (a.bests ?? []).map((b) => b.distance))).toEqual(expect.arrayContaining(['10k', 'half', 'marathon', '50k']))
  const hidden = activities.filter((a: { private: boolean }) => a.private)
  expect(hidden.length).toBeGreaterThan(0)
  for (const a of hidden) expect(a).toMatchObject({ name: null, at: null, polyline: null, race: false, prs: 0, high: null })
  const routes = activities.filter((a: { polyline: string | null }) => a.polyline)
  expect(routes.length).toBeGreaterThan(0)
  for (const { at: [lat] } of routes) expect(Math.abs(lat - 41.15)).toBeGreaterThan(1) // none near home
})

test('a stranger can’t connect, and a friend with an invite can', async ({ page, request }) => {
  await connect(page, 'João')
  await expect(page.getByRole('alert').first()).toContainText('for friends only')
  await connect(page, 'João unticked', `/${invite}`)
  await expect(page.getByRole('alert').first()).toContainText('leave that box ticked')
  expect(await sql(request, `select id from users where id = ${JOAO}`)).toEqual([])
  // The invite is still there for the second try.
  await page.getByRole('link', { name: 'Connect with Strava' }).click()
  await page.getByRole('link', { name: 'João', exact: true }).click()
  await playing(page, 'João')
})

test('a login that didn’t start here is refused', async ({ page }) => {
  await page.goto('/api/auth/strava/callback?code=code-101&scope=activity:read_all&state=abc.xyz')
  await expect(page.getByRole('alert').first()).toContainText('Safari or Chrome')
  expect((await page.context().cookies()).some((c) => c.name === 'session')).toBe(false)
  await page.context().addCookies([{ name: 'session', value: `${MARTA}.9999999999999.forged`, domain: 'localhost', path: '/' }])
  await page.goto('/recap')
  await expect(page.getByRole('link', { name: 'Connect with Strava' })).toBeVisible()
})

test('the daily job needs its password, clears old copies and signs up for Strava’s notifications', async ({ request }) => {
  expect((await request.get('/api/cron/purge')).status()).toBe(401)
  await sql(request, `update imports set fetched_at = now() - interval '21 hours' where user_id = ${JOAO}`)
  const run = () => request.get('/api/cron/purge', { headers: { authorization: 'Bearer cron-secret' } })
  expect(await (await run()).json()).toEqual({ imports: 1, users: 0 })
  expect((await run()).status()).toBe(200)
  const subscriptions = await (await request.get(`${FAKE}/test/subscriptions`)).json()
  expect(subscriptions).toHaveLength(1)
  webhook = subscriptions[0].callback_url
})

test('a change on Strava drops our copy, and only with the secret address', async ({ page, request }) => {
  await connect(page, 'Marta')
  await playing(page, 'Marta')
  const calls = async () => (await (await request.get(`${FAKE}/test/log`)).json()).filter((l: string) => l.includes('activities')).length
  const before = await calls()
  await page.reload()
  await playing(page, 'Marta')
  expect(await calls()).toBe(before) // from the copy
  const event = { object_type: 'activity', aspect_type: 'delete', object_id: 1, owner_id: MARTA, updates: {} }
  expect((await request.post('/api/strava/webhook/wrong', { data: event })).status()).toBe(404)
  expect(await sql(request, `select 1 from imports where user_id = ${MARTA}`)).toHaveLength(1)
  expect((await request.post(webhook, { data: event })).status()).toBe(200)
  await page.reload()
  await playing(page, 'Marta')
  expect(await calls()).toBeGreaterThan(before)
})

test('when Strava has problems the page says so and offers another try', async ({ page, request }) => {
  await connect(page, 'Marta')
  await playing(page, 'Marta')
  await sql(request, 'delete from imports')
  await request.post(`${FAKE}/test/down`, { data: '429', headers: { 'content-type': 'text/plain' } })
  await page.reload()
  await expect(page.getByRole('alert').first()).toContainText('Wait 15 minutes')
  await page.screenshot({ path: 'test-results/recap-failed.png', fullPage: true })
  await request.post(`${FAKE}/test/down`, { data: '0', headers: { 'content-type': 'text/plain' } })
  await page.getByRole('link', { name: 'Try again' }).click()
  await playing(page, 'Marta')
})

test('the recap opens even when best times can’t be read', async ({ page, request }) => {
  const details = (status: string) => request.post(`${FAKE}/test/details-down`, { data: status, headers: { 'content-type': 'text/plain' } })
  await details('429')
  await connect(page, 'Marta')
  await playing(page, 'Marta')
  expect(await sql(request, `select 1 from imports where user_id = ${MARTA} and activities::text like '%"bests"%'`)).toEqual([])
  await details('0')
})

test('deleting removes everything and says so', async ({ page, request }) => {
  await connect(page, 'Marta')
  await playing(page, 'Marta')
  await finish(page)
  await page.getByText('Delete my data').click()
  await page.getByRole('button', { name: 'Delete everything' }).click()
  await expect(page.getByRole('alert').first()).toContainText('We deleted all your data and removed our access')
  expect(await sql(request, `select id from users where id = ${MARTA} union select user_id from imports where user_id = ${MARTA}`)).toEqual([])
  expect(await (await request.get(`${FAKE}/test/log`)).json()).toContain('POST /oauth/revoke')
  await page.goto('/recap')
  await expect(page.getByRole('link', { name: 'Connect with Strava' })).toBeVisible()
})

test('removing the app on Strava deletes the person here, with or without the notification', async ({ page, request }) => {
  await connect(page, 'João')
  await playing(page, 'João')
  await request.post(webhook, { data: { object_type: 'athlete', aspect_type: 'update', object_id: JOAO, owner_id: JOAO, updates: { authorized: 'false' } } })
  expect(await sql(request, 'select id from users')).toEqual([])

  await connect(page, 'João')
  await playing(page, 'João')
  await sql(request, 'delete from imports')
  await request.post(`${FAKE}/test/revoke`, { data: String(JOAO), headers: { 'content-type': 'text/plain' } })
  await page.reload()
  await expect(page.getByRole('alert').first()).toContainText('was removed, so we deleted your data')
  expect(await sql(request, 'select id from users')).toEqual([])
})
