import { expect, test } from 'vitest'
import { decrypt, encrypt, sessionToken, sessionUserId } from './secrets'

process.env.APP_SECRET = 'only-for-tests'

test('tokens come back the same, look different each time, and can’t be edited', () => {
  const [a, b] = [encrypt('refresh-ção'), encrypt('refresh-ção')]
  expect(decrypt(a)).toBe('refresh-ção')
  expect(a).not.toBe(b)
  const bytes = Buffer.from(a, 'base64url')
  bytes[bytes.length - 1] ^= 1
  expect(() => decrypt(bytes.toString('base64url'))).toThrow()
})

test('a session only works for its owner and until it expires', () => {
  const token = sessionToken('101', 1000)
  expect(sessionUserId(token, 2000)).toBe('101')
  expect(sessionUserId(token.replace('101', '102'), 2000)).toBeNull()
  expect(sessionUserId(token, 1000 + 91 * 86400_000)).toBeNull()
  for (const bad of [undefined, '', '101', '101.9999999999999', '101.9999999999999.']) expect(sessionUserId(bad)).toBeNull()
})
