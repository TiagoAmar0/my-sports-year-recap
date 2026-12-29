'use client'

import { useState } from 'react'
import { button } from '@/components/button'
import { useMessages } from '@/components/Lang'

type Props = { /** On this site, e.g. /party/ABC234 */ path: string; label: string; text: string; className?: string }

export function InviteButton({ path, label, text, className = 'border-2 border-ink' }: Props) {
  const m = useMessages().account
  const [copied, setCopied] = useState(false)
  async function invite() {
    const url = `${location.origin}${path}`
    // Closing the share sheet rejects too, so there is nothing to report.
    if (navigator.share) return navigator.share({ text, url }).catch(() => {})
    await navigator.clipboard.writeText(url)
    setCopied(true)
  }
  return <button type="button" className={`${button} ${className}`} onClick={invite}><span aria-live="polite">{copied ? m.copied : label}</span></button>
}
