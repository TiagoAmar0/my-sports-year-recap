import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 60_000,
  // Real Chrome: Playwright's bundled Chromium has no H.264 encoder.
  use: { baseURL: 'http://localhost:3100', channel: 'chrome', viewport: { width: 390, height: 844 }, hasTouch: true },
  // Both use the same database, and the team tests start from an empty one.
  projects: [{ name: 'app', testIgnore: /party/ }, { name: 'party', testMatch: /party/, dependencies: ['app'] }],
  webServer: [
    { command: 'node --experimental-strip-types --disable-warning=ExperimentalWarning e2e/servers.mjs', url: 'http://localhost:3101/test/log', reuseExistingServer: false },
    {
      // Always a fresh build, so the tests can't pass against old code.
      command: 'npx next build && npx next start -p 3100', url: 'http://localhost:3100/demo', reuseExistingServer: false, timeout: 120_000,
      env: {
        STRAVA_URL: 'http://localhost:3101', STRAVA_CLIENT_ID: '1', STRAVA_CLIENT_SECRET: 'strava-secret',
        POSTGRES_URL: 'postgres://postgres:postgres@localhost:3102/postgres?sslmode=disable&supa=pooler',
        APP_SECRET: 'only-for-tests', CRON_SECRET: 'cron-secret', CONTACT_EMAIL: 'hello@example.com',
      },
    },
  ],
})
