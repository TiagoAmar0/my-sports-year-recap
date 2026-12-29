import { headers } from 'next/headers'
import { langFor } from './i18n'

export async function requestLang() {
  const h = await headers()
  // Vercel adds the visitor's country. Without it (local development), go by the browser's language.
  return langFor(h.get('x-vercel-ip-country') ?? (h.get('accept-language')?.startsWith('pt-PT') ? 'PT' : null))
}
