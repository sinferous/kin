// Kin UI polish: the KIN logo opens the application menu (no "…" button), Kin Mobile is hidden,
// and the status bar shows whole-PC CPU and RAM bars.
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { ensureTerminalVisible } from '../desktop/renderer-probes/store'

test('Kin logo opens the menu, Mobile is hidden, CPU and RAM show in the status bar', async ({
  electronApp,
  orcaPage
}, testInfo) => {
  await ensureTerminalVisible(orcaPage, 30_000)

  // Only one visible "Application menu" control: the KIN logo in the top bar.
  const menuButtons = orcaPage.getByRole('button', {
    name: 'Application menu'
  })
  await expect(menuButtons).toHaveCount(1)
  await expect(menuButtons.first()).toHaveClass(/kin-brand/)
  await expect(menuButtons.first()).toBeVisible()

  // Clicking it pops the native menu: count popups in main instead of opening a real one.
  await electronApp.evaluate(({ Menu }) => {
    const state = globalThis as unknown as { kinMenuPopups: number }
    state.kinMenuPopups = 0
    Menu.prototype.popup = function popup(): void {
      state.kinMenuPopups += 1
    }
  })
  await menuButtons.first().click()
  await expect
    .poll(() =>
      electronApp.evaluate(() => (globalThis as unknown as { kinMenuPopups: number }).kinMenuPopups)
    )
    .toBe(1)

  // Kin Mobile is not offered in the sidebar, even when its setting is on.
  await orcaPage.evaluate(() =>
    window.__store!.getState().updateSettings({ showMobileButton: true })
  )
  await expect(orcaPage.getByText('Kin Mobile', { exact: true })).toHaveCount(0)

  // CPU and RAM bars with numbers.
  const stats = orcaPage.locator('[data-kin-sys-stats]')
  await expect(stats).toBeVisible({ timeout: 15_000 })
  await expect(stats).toContainText('CPU')
  await expect(stats).toContainText('RAM')
  await expect
    .poll(async () => (await stats.textContent()) ?? '', { timeout: 15_000 })
    .toMatch(/CPU\d{1,3}%RAM\d{1,3}%/)
  await expect(stats).toHaveAttribute('title', /RAM: .+ GB used, .+ GB free of .+ GB/)

  await orcaPage.screenshot({ path: testInfo.outputPath('kin-ui-polish.png') })

  // Dark theme with the sidebar open: a picture of the project marks and the status bar.
  await orcaPage.evaluate(() => window.__store!.getState().updateSettings({ theme: 'dark' }))
  const sidebarToggle = orcaPage.getByRole('button', { name: 'Toggle sidebar' }).first()
  if (await sidebarToggle.isVisible()) {
    await sidebarToggle.click()
  }
  await orcaPage.waitForTimeout(800)
  await orcaPage.screenshot({ path: testInfo.outputPath('kin-ui-polish-dark.png') })
})
