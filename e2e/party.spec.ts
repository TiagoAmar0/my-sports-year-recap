import { expect, test, type APIRequestContext, type Browser, type Page } from '@playwright/test'

// One team from start to finish, so the order matters. Runs after the other tests, see playwright.config.ts.
test.describe.configure({ mode: 'serial' })

const FAKE = 'http://localhost:3101'
const [MARTA, JOAO, INES] = [101, 102, 103]
const sql = async (request: APIRequestContext, query: string) => (await request.post(`${FAKE}/test/sql`, { data: query, headers: { 'content-type': 'text/plain' } })).json()
const phone = async (browser: Browser) => (await browser.newContext()).newPage()
const connect = async (page: Page, who: string) => {
  await page.getByRole('link', { name: 'Connect with Strava' }).click()
  await page.getByRole('link', { name: who, exact: true }).click()
}
const join = (page: Page) => page.getByRole('button', { name: 'I agree, join' }).click()
const ready = (page: Page, count: number) => expect(page.getByText('Ready', { exact: true })).toHaveCount(count)
const playing = (page: Page) => expect(page.getByText(/^Slide 1 of /)).toBeAttached({ timeout: 20_000 })
const finish = (page: Page) => page.getByRole('button', { name: 'Go to video' }).click()
const saved = async (request: APIRequestContext) => (await sql(request, `select recap from parties where code = '${code}'`))[0].recap

let marta: Page
let joao: Page
let ines: Page
let code = ''

test.beforeAll(async ({ browser }) => {
  ;[marta, joao, ines] = await Promise.all([phone(browser), phone(browser), phone(browser)])
})

test('someone starts a team and gets a code', async () => {
  await marta.goto('/')
  await connect(marta, 'Marta')
  await marta.goto('/party')
  await expect(marta.getByText('What the team will see')).toBeVisible()
  await marta.getByRole('button', { name: 'I agree, start a team' }).click()
  await marta.waitForURL(/\/party\/[A-Z0-9]{6}$/)
  code = marta.url().split('/').at(-1)!
  await ready(marta, 1)
  await expect(marta.getByRole('button', { name: 'Start', exact: true })).toBeDisabled()
})

test('friends join with the link or the code, after agreeing to share', async ({ request }) => {
  // The team's link also works as the invite to the app.
  await joao.goto(`/party/${code}`)
  await expect(joao.getByRole('heading', { name: 'You’re invited' })).toBeVisible()
  await connect(joao, 'João')
  await expect(joao.getByText('What the team will see')).toBeVisible()
  expect(await sql(request, `select 1 from party_members where user_id = ${JOAO}`)).toEqual([])
  await join(joao)
  await ready(joao, 2)
  await expect(joao.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0)

  await ines.goto('/party')
  await ines.getByLabel('Team code').fill('zzz zzz')
  await ines.getByRole('button', { name: 'Open' }).click()
  await expect(ines.getByRole('alert').first()).toContainText('no team with that code')
  await ines.getByLabel('Team code').fill(` ${code.toLowerCase()} `)
  await ines.getByRole('button', { name: 'Open' }).click()
  await connect(ines, 'Inês')
  await join(ines)
  await ready(ines, 3)
  await ready(marta, 3) // without touching anything
  await marta.screenshot({ path: 'test-results/lobby.png', fullPage: true })
})

test('people with the same first name get letters of their surname', async ({ request }) => {
  await sql(request, `update users set name = 'Marta', surname = 'Santos' where id = ${JOAO}`)
  await expect(marta.getByText('Marta Si', { exact: true })).toBeVisible()
  await expect(marta.getByText('Marta Sa', { exact: true })).toBeVisible()
  await marta.setViewportSize({ width: 320, height: 800 })
  await marta.screenshot({ path: 'test-results/lobby-namesakes.png', fullPage: true })
  await marta.setViewportSize({ width: 390, height: 844 })
  const teams = await marta.context().newPage()
  await teams.goto('/party')
  await expect(teams.getByText('Marta Si, Marta Sa, Inês')).toBeVisible()
  await teams.close()
  await sql(request, `update users set name = 'João', surname = 'Silva' where id = ${JOAO}`)
  await expect(marta.getByText('João', { exact: true })).toBeVisible()
})

test('people outside the team see and change nothing', async ({ browser, request }) => {
  const stranger = await phone(browser)
  await stranger.goto(`/party/${code}`)
  await connect(stranger, 'Rui')
  await expect(stranger.getByText('What the team will see')).toBeVisible()
  await expect(stranger.getByText('João')).toHaveCount(0)
  for (const [method, path] of [['get', ''], ['post', '/import'], ['post', '/recap']] as const) {
    expect((await stranger.request[method](`/api/party/${code}${path}`)).status()).toBe(404)
    expect((await request[method](`/api/party/${code}${path}`)).status()).toBe(404)
  }
})

test('the host starts and everyone’s phone opens the recap', async ({ request }) => {
  await marta.getByRole('button', { name: 'Start', exact: true }).click()
  await Promise.all([marta, joao, ines].map(playing))
  const { recap, missing } = await saved(request)
  expect(missing).toEqual([])
  expect(recap.members.map((m: { name: string }) => m.name)).toEqual(['Marta', 'João', 'Inês'])
  // No Strava ids, routes or activity titles reach the others.
  const text = JSON.stringify(recap)
  for (const id of [MARTA, JOAO, INES]) expect(text).not.toContain(`"${id}"`)
  expect(text).not.toMatch(/polyline|Morning Run/)
  for (const { route } of recap.trips) expect(route).toEqual([])
  await finish(joao)
  await expect(joao.getByText('Reopen so more people can join')).toHaveCount(0)
  await joao.screenshot({ path: 'test-results/party-end.png', fullPage: true })
})

test('a deletion on Strava removes the recap, and the next visit makes a new one', async ({ request }) => {
  expect(await saved(request)).not.toBeNull()
  await sql(request, `delete from imports where user_id = ${INES}`) // what the webhook does
  expect(await saved(request)).toBeNull()
  await marta.reload()
  await playing(marta)
  expect((await saved(request)).recap.members).toHaveLength(3)
})

test('a recap made by an older version is made again', async ({ request }) => {
  await sql(request, `update parties set recap = '{"recap":{"boards":[]},"missing":[]}' where code = '${code}'`)
  await marta.reload()
  await playing(marta)
  expect((await saved(request)).recap.joint.activities).toBeGreaterThan(0)
})

test('someone whose Strava can’t be read is named and can be added later', async ({ request }) => {
  await sql(request, `delete from imports where user_id = ${INES}`)
  const strava = (status: string) => request.post(`${FAKE}/test/down`, { data: status, headers: { 'content-type': 'text/plain' } })
  await strava('500')
  await marta.reload()
  await playing(marta)
  await finish(marta)
  await expect(marta.getByText('Without Inês')).toBeVisible()
  await strava('0')
  await marta.getByRole('button', { name: 'Refresh the recap' }).click()
  await expect.poll(async () => (await saved(request))?.missing).toEqual([])
})

test('leaving takes your data out, and the host’s role passes on', async ({ request }) => {
  await marta.reload()
  await playing(marta)
  await finish(marta)
  await marta.getByText('Leave the team').click()
  await marta.getByRole('button', { name: 'Leave now' }).click()
  await expect(marta.getByRole('alert').first()).toContainText('You left the team')
  await marta.goto(`/party/${code}`)
  await expect(marta.getByRole('alert').first()).toContainText('already started')

  await joao.reload()
  await playing(joao)
  expect((await saved(request)).recap.members.map((m: { name: string }) => m.name)).toEqual(['João', 'Inês'])
  await finish(joao)
  await joao.getByRole('button', { name: 'Reopen so more people can join' }).click()
  await ready(joao, 2)
})

test('the host removes someone, and can’t start alone', async () => {
  await ines.reload()
  await ready(ines, 2)
  await joao.getByRole('button', { name: 'Remove Inês' }).click()
  await ready(joao, 1)
  await expect(joao.getByRole('button', { name: 'Start', exact: true })).toBeDisabled()
  await expect(ines.getByRole('heading', { name: 'You’re invited' })).toBeVisible()
})

test('ten is the limit', async ({ request }) => {
  await sql(request, `insert into users (id, name, access_token, refresh_token, token_expires_at) select 900 + n, 'Extra ' || n, 'x', 'x', now() from generate_series(1, 10) n`)
  await sql(request, `insert into party_members (code, user_id, bib) select '${code}', 900 + n, n from generate_series(1, 10) n where not exists (select from party_members where code = '${code}' and bib = n)`)
  expect(await sql(request, `select bib from party_members where code = '${code}'`)).toHaveLength(10)
  await ines.reload()
  await expect(ines.getByRole('alert').first()).toContainText('This team is full')
  await expect(ines.getByRole('button', { name: 'I agree, join' })).toHaveCount(0)
  await joao.screenshot({ path: 'test-results/lobby-full.png', fullPage: true })
  await sql(request, 'delete from users where id > 900')
})

test('the host deletes the team for everyone', async ({ request }) => {
  await joao.reload()
  await joao.getByText('Delete the team').click()
  await joao.getByRole('button', { name: 'Delete for everyone' }).click()
  await expect(joao.getByRole('alert').first()).toContainText('The team and its recap are gone')
  expect(await sql(request, 'select code from parties')).toEqual([])
  await ines.goto(`/party/${code}`)
  await expect(ines.getByRole('alert').first()).toContainText('no team with that code')
})
