import type { Metadata, Viewport } from 'next'
import { Barlow, Barlow_Condensed } from 'next/font/google'
import type { ReactNode } from 'react'
import { LangProvider } from '@/components/Lang'
import { APP_NAME } from '@/lib/config'
import { LOCALES, messages } from '@/lib/i18n'
import { requestLang } from '@/lib/requestLang'
import './globals.css'

const display = Barlow_Condensed({ weight: ['600', '900'], subsets: ['latin', 'latin-ext'], variable: '--font-barlow-condensed' })
const body = Barlow({ weight: ['400', '600'], subsets: ['latin', 'latin-ext'], variable: '--font-barlow' })

export async function generateMetadata(): Promise<Metadata> {
  return { title: APP_NAME, description: messages[await requestLang()].tagline }
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f5f1e6' }

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await requestLang()
  return (
    <html lang={LOCALES[lang]} className={`${display.variable} ${body.variable}`}>
      <body className="min-h-dvh antialiased">
        <LangProvider lang={lang}>{children}</LangProvider>
      </body>
    </html>
  )
}
