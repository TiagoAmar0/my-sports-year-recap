import { expect, test } from '@playwright/test'

for (const [country, browser, lang, button] of [
  ['PT', 'en-GB', 'pt-PT', 'Ir para o vídeo'],
  ['FR', 'pt-PT', 'en-GB', 'Go to video'],
] as const) {
  test(`${country} visitors get ${lang}`, async ({ browser: chrome }) => {
    const page = await chrome.newPage({ locale: browser, extraHTTPHeaders: { 'x-vercel-ip-country': country } })
    await page.goto('/demo')
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.getByRole('button', { name: button })).toBeVisible()
  })
}
