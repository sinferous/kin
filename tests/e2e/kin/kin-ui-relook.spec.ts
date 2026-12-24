// Kin UI relook (2026-12-12): workspaces in a pill track well clear of the logo, page buttons in one
// pill group, no duplicate sidebar Search, coloured usage bars, and the collapsed sidebar rail.
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { ensureTerminalVisible } from '../desktop/renderer-probes/store'

test('Kin relook: pill track, tool group, rail and screenshots', async ({ orcaPage }, testInfo) => {
  await ensureTerminalVisible(orcaPage, 30_000)
  await orcaPage.evaluate(() => window.__store!.getState().updateSettings({ theme: 'dark' }))
  // Sidebar open for the first pictures (the test profile starts with it closed).
  await orcaPage.evaluate(() => {
    const s = window.__store!.getState()
    if (!s.sidebarOpen) {
      s.toggleSidebar()
    }
  })

  // The pill track starts at least 48 px after the logo.
  const brand = orcaPage.locator('.kin-brand')
  const track = orcaPage.locator('nav.kin-tabs')
  await expect(track).toBeVisible()
  const brandBox = await brand.boundingBox()
  const trackBox = await track.boundingBox()
  expect(brandBox && trackBox).toBeTruthy()
  expect(trackBox!.x - (brandBox!.x + brandBox!.width)).toBeGreaterThanOrEqual(48)

  // Page buttons sit in one pill group.
  const tools = orcaPage.locator('.kin-tools')
  await expect(tools).toBeVisible()
  await expect(tools.locator('button')).toHaveCount(8)
  await expect(tools.getByRole('button', { name: 'Read the last answer' })).toBeVisible()
  await tools.getByRole('button', { name: 'Mute Kin' }).click()
  await expect(tools.getByRole('button', { name: 'Let Kin speak' })).toBeVisible()

  // The sidebar's own Search row is hidden in Kin Desk (the top bar has Search).
  await expect(orcaPage.locator('[data-kin-sidebar-search]')).toBeHidden()

  // CPU and RAM bars carry a colour level.
  await expect(orcaPage.locator('[data-kin-sys-stats] .kin-usage-bar').first()).toHaveClass(
    /is-(ok|mid|high)/,
    { timeout: 15_000 }
  )

  await orcaPage.waitForTimeout(600)
  await orcaPage.screenshot({ path: testInfo.outputPath('kin-relook-dark.png') })

  await orcaPage.evaluate(() => window.__store!.getState().updateSettings({ theme: 'light' }))
  await orcaPage.waitForTimeout(600)
  await orcaPage.screenshot({ path: testInfo.outputPath('kin-relook-light.png') })

  // Closing the sidebar shows the project rail.
  await orcaPage.evaluate(() => window.__store!.getState().updateSettings({ theme: 'dark' }))
  await orcaPage.evaluate(() => {
    const s = window.__store!.getState()
    if (s.sidebarOpen) {
      s.toggleSidebar()
    }
  })
  const rail = orcaPage.locator('nav.kin-rail')
  await expect(rail).toBeVisible()
  await expect(rail.getByRole('button', { name: 'Open sidebar' })).toBeVisible()
  await orcaPage.waitForTimeout(400)
  await orcaPage.screenshot({ path: testInfo.outputPath('kin-relook-rail.png') })
})
