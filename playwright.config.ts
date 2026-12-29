import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 60_000,
  // Real Chrome: Playwright's bundled Chromium has no H.264 encoder.
  use: { baseURL: 'http://localhost:3100', channel: 'chrome', viewport: { width: 390, height: 844 }, hasTouch: true },
  // Always a fresh build, so the tests can't pass against old code.
  webServer: { command: 'npx next build && npx next start -p 3100', url: 'http://localhost:3100/demo', reuseExistingServer: false },
})
