import { Waiting } from '@/components/Waiting'
import { messages } from '@/lib/i18n'
import { requestLang } from '@/lib/requestLang'

export default async function Loading() {
  const m = messages[await requestLang()].account
  return <Waiting title={m.loading} line={m.loadingLine} />
}
