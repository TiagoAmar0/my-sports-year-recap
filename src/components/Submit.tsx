'use client'

import type { ComponentProps } from 'react'
import { useFormStatus } from 'react-dom'
import { button } from '@/components/button'

/** Can't be pressed twice while its form is being sent. */
export function Submit({ className, disabled, ...props }: ComponentProps<'button'>) {
  const { pending } = useFormStatus()
  return <button {...props} disabled={disabled || pending} className={`${button} disabled:cursor-default disabled:opacity-40 ${className}`} />
}
