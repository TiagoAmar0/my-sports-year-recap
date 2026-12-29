import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'
import { env } from './env'

/** One secret in the settings, a separate key for each use. */
const key = (purpose: string) => Buffer.from(hkdfSync('sha256', env('APP_SECRET'), '', purpose, 32))

export function encrypt(value: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key('tokens'), iv)
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64url')
}

export function decrypt(value: string) {
  const bytes = Buffer.from(value, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', key('tokens'), bytes.subarray(0, 12), { authTagLength: 16 })
  decipher.setAuthTag(bytes.subarray(12, 28))
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8')
}

export const sign = (purpose: string, value = '') => createHmac('sha256', key(purpose)).update(value).digest('base64url')

export function same(a: string, b: string) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}

/** Lets a new person connect. Without one, strangers could use up the 10 places Strava allows. */
export const inviteCode = () => sign('invite').slice(0, 16)
/** Strava doesn't sign its notifications, so their address is the secret. */
export const webhookSecret = () => sign('webhook')

const SESSION_DAYS = 90
export const sessionMaxAge = SESSION_DAYS * 86400

export function sessionToken(userId: string, now = Date.now()) {
  const value = `${userId}.${now + sessionMaxAge * 1000}`
  return `${value}.${sign('session', value)}`
}

export function sessionUserId(token: string | undefined, now = Date.now()) {
  const [id, expires, signature] = token?.split('.') ?? []
  return signature && same(signature, sign('session', `${id}.${expires}`)) && Number(expires) > now ? id : null
}
