// A real Postgres in memory with our migrations, and a made-up Strava. Started by playwright.config.ts.
import { PGlite } from '@electric-sql/pglite'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { setTimeout } from 'node:timers/promises'
import { fakeAthletes, fakeDetail } from '../src/lib/fixtures/athletes.ts'

const db = await PGlite.create()
for (const file of readdirSync('supabase/migrations').sort()) await db.exec(readFileSync(`supabase/migrations/${file}`, 'utf8'))
// The socket server lets another connection in between the steps of one query, which a real Postgres never does.
// It does wait for transactions, so an unfinished query counts as one: P, B, D, E, C and H are steps, and S ends it.
let halfway = false
const [run, inTransaction] = [db.execProtocolRawStream.bind(db), db.isInTransaction.bind(db)]
db.execProtocolRawStream = (message, options) => {
  halfway = 'PBDECH'.includes(String.fromCharCode(message[0])) && message.at(-5) !== 'S'.charCodeAt(0)
  return run(message, options)
}
db.isInTransaction = () => halfway || inTransaction()
await new PGLiteSocketServer({ db, port: 3102, host: 'localhost', maxConnections: 20 }).start()

const athletes = fakeAthletes(2026).map((a, i) => ({ ...a, id: 101 + i }))
for (const a of athletes[0].activities) a.device_name = 'Garmin Forerunner 265'
const tokens = new Map() // token -> athlete id
const log = []
const subscriptions = []
let down = 0
let detailsDown = 0
let serial = 0

function issue(id, lifetime) {
  for (const [token, owner] of tokens) if (owner === id) tokens.delete(token)
  const [access_token, refresh_token] = [`access-${++serial}`, `refresh-${serial}`]
  tokens.set(access_token, id).set(refresh_token, id)
  return { access_token, refresh_token, expires_at: Math.floor(Date.now() / 1000) + lifetime }
}

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost:3101')
  let raw = ''
  for await (const chunk of request) raw += chunk
  const body = new URLSearchParams(raw)
  const send = (status, value, type = 'application/json') => response.writeHead(status, { 'content-type': type }).end(typeof value === 'string' ? value : JSON.stringify(value))
  const app = (from) => from.get('client_id') === '1' && from.get('client_secret') === 'strava-secret'
  const key = `${request.method} ${url.pathname}`

  // For the tests themselves
  if (key === 'POST /test/sql') {
    while (db.isInTransaction()) await setTimeout(1)
    return send(200, (await db.query(raw)).rows)
  }
  if (key === 'GET /test/log') return send(200, log)
  if (key === 'GET /test/subscriptions') return send(200, subscriptions)
  if (key === 'POST /test/down') return send(200, { down: (down = Number(raw)) })
  if (key === 'POST /test/details-down') return send(200, { detailsDown: (detailsDown = Number(raw)) })
  if (key === 'POST /test/revoke') {
    for (const [token, owner] of tokens) if (owner === Number(raw)) tokens.delete(token)
    return send(200, {})
  }

  log.push(key)
  if (key === 'GET /oauth/authorize') {
    const back = (query) => `${url.searchParams.get('redirect_uri')}?${new URLSearchParams({ state: url.searchParams.get('state'), ...query })}`.replaceAll('&', '&amp;')
    const links = athletes.flatMap((a) => [
      `<a href="${back({ code: `code-${a.id}`, scope: url.searchParams.get('scope') })}">${a.name}</a>`,
      `<a href="${back({ code: `code-${a.id}`, scope: 'read' })}">${a.name} unticked</a>`,
    ])
    return send(200, `${links.join('<br>')}<br><a href="${back({ error: 'access_denied' })}">Cancel</a>`, 'text/html; charset=utf-8')
  }
  if (key === 'POST /oauth/token') {
    if (!app(body)) return send(401, { message: 'Authorization Error', errors: [{ resource: 'Application', field: 'client_secret', code: 'invalid' }] })
    if (body.get('grant_type') === 'refresh_token') {
      const id = tokens.get(body.get('refresh_token'))
      if (!id) return send(400, { message: 'Bad Request', errors: [{ resource: 'RefreshToken', field: 'refresh_token', code: 'invalid' }] })
      return send(200, issue(id, 21600))
    }
    const athlete = athletes.find((a) => `code-${a.id}` === body.get('code'))
    // Expires at once, so every first import also tests swapping the tokens.
    return send(200, { ...issue(athlete.id, 0), athlete: { id: athlete.id, firstname: athlete.name, lastname: 'Silva' } })
  }
  if (key === 'POST /oauth/revoke') {
    if (request.headers.authorization !== `Basic ${Buffer.from('1:strava-secret').toString('base64')}`) return send(401, {})
    const id = tokens.get(body.get('token'))
    for (const [token, owner] of tokens) if (owner === id) tokens.delete(token)
    return send(200, '')
  }
  if (key === 'GET /api/v3/athlete/activities') {
    if (down) return send(down, { message: 'Error', errors: [] })
    const id = tokens.get(request.headers.authorization?.replace('Bearer ', ''))
    if (!id) return send(401, { message: 'Authorization Error', errors: [{ resource: 'Athlete', field: 'access_token', code: 'invalid' }] })
    const [page, size, after, before] = ['page', 'per_page', 'after', 'before'].map((p) => Number(url.searchParams.get(p)))
    const now = Date.now()
    const list = athletes.find((a) => a.id === id).activities.filter((a) => {
      const start = Date.parse(a.start_date)
      return start < now && start / 1000 > after && start / 1000 < before
    })
    return send(200, list.slice((page - 1) * size, page * size))
  }
  if (url.pathname.startsWith('/api/v3/activities/')) {
    if (detailsDown) return send(detailsDown, { message: 'Rate Limit Exceeded', errors: [] })
    const owner = athletes.find((a) => a.id === tokens.get(request.headers.authorization?.replace('Bearer ', '')))
    const activity = owner?.activities.find((a) => a.id === Number(url.pathname.split('/').at(-1)))
    return activity ? send(200, fakeDetail(activity)) : send(404, {})
  }
  if (url.pathname.startsWith('/api/v3/push_subscriptions')) {
    if (!app(request.method === 'POST' ? body : url.searchParams)) return send(401, {})
    if (request.method === 'GET') return send(200, subscriptions)
    if (request.method === 'DELETE') return subscriptions.splice(0), response.writeHead(204).end()
    const check = await fetch(`${body.get('callback_url')}?${new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.challenge': 'c123', 'hub.verify_token': body.get('verify_token') })}`)
    if (check.status !== 200 || (await check.json())['hub.challenge'] !== 'c123') return send(400, { message: 'callback url not verifiable' })
    subscriptions.push({ id: 1, callback_url: body.get('callback_url') })
    return send(201, { id: 1 })
  }
  send(404, {})
}).listen(3101, 'localhost')
