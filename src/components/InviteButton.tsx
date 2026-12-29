'use client'

import { useState } from 'react'
import { button } from '@/components/button'
import { useMessages } from '@/components/Lang'

export function InviteButton({ code }: { code: string }) {
  const m = useMessages().account
  const [copied, setCopied] = useState(false)
  async function invite() {
    const url = `${location.origin}/?invite=${code}`
    // Closing the share sheet rejects too, so there is nothing to report.
    if (navigator.share) return navigator.share({ text: m.inviteText, url }).catch(() => {})
    await navigator.clipboard.writeText(url)
    setCopied(true)
  }
  return <button className={`${button} border-2 border-ink`} onClick={invite}><span aria-live="polite">{copied ? m.copied : m.invite}</span></button>
}
