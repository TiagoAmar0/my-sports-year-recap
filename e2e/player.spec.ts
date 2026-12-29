import { expect, test, type Page } from '@playwright/test'

const slide = (page: Page, text: RegExp) => expect(page.getByText(text)).toBeAttached()

test('tap to move, tap a chart for details, hold to pause', async ({ page }) => {
  await page.goto('/demo')
  await slide(page, /^Slide 1 of/)
  const canvas = (await page.locator('canvas').boundingBox())!
  const right = [canvas.x + canvas.width * 0.8, canvas.y + canvas.height * 0.95] as const
  await page.touchscreen.tap(...right)
  await slide(page, /^Slide 2 of/)
  await page.touchscreen.tap(...right)
  await slide(page, /^Slide 3 of/)
  await page.touchscreen.tap(...right)
  await slide(page, /^Slide 4 of/)

  await page.getByRole('button', { name: /^Running/ }).click()
  await expect(page.getByRole('status')).toContainText('Activities:')
  await page.touchscreen.tap(...right) // closes the detail first
  await expect(page.getByRole('status')).toHaveCount(0)
  await slide(page, /^Slide 4 of/)

  await page.mouse.move(...right)
  await page.mouse.down()
  await page.waitForTimeout(600)
  await page.mouse.up()
  await slide(page, /^Slide 4 of/)
})

test('moves on by itself', async ({ page }) => {
  await page.goto('/demo')
  await expect(page.getByText(/^Slide 2 of/)).toBeAttached({ timeout: 12_000 })
})

test('stays put when paused', async ({ page }) => {
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Pause' }).click()
  await page.waitForTimeout(8000)
  await slide(page, /^Slide 1 of/)
})

test('slides for the video can be chosen', async ({ page }) => {
  await page.goto('/demo?mode=party')
  await page.getByRole('button', { name: 'Go to video' }).click()
  await page.getByRole('button', { name: 'Choose slides' }).click()
  const boxes = page.getByRole('checkbox')
  await expect(page.getByText(/^15 chosen, 60 seconds/)).toBeVisible()
  await expect(boxes.last()).toBeChecked() // the final slide is one of the best
  await expect(page.locator('input:disabled')).toHaveCount((await boxes.count()) - 15)
  await boxes.first().uncheck()
  await expect(page.locator('input:disabled')).toHaveCount(0)
  for (const box of await boxes.all()) await box.uncheck()
  await expect(page.getByRole('button', { name: 'Make video' })).toBeDisabled()
})
