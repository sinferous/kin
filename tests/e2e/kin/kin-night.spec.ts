// Kin night queue: the tab "Tonight" keeps a list of tasks, and starts them one after the other
// only when the user presses Start. The chats run a stand-in agent that uses no tokens.
import path from 'node:path'
import type { Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { ensureTerminalVisible } from '../desktop/renderer-probes/store'

const STAND_IN = path
  .join(process.cwd(), 'tests', 'e2e', 'fixtures', 'kin-stand-in-agent.cjs')
  .replaceAll('\\', '/')

/** Opens the tab. No real agent can start in these tests. */
async function openTonight(page: Page): Promise<Locator> {
  await ensureTerminalVisible(page, 30_000)
  await page.evaluate(async (command) => {
    await window.__store!.getState().updateSettings({
      defaultTuiAgent: 'claude',
      agentCmdOverrides: { claude: command },
      nativeChatProviders: {}
    })
  }, `node "${STAND_IN}"`)
  await page.locator('.kin-tools').getByRole('button', { name: 'For you' }).click()
  const panel = page.getByRole('complementary', { name: 'For you' })
  await panel.getByRole('tab', { name: 'Tonight' }).click()
  return panel
}

async function addTask(panel: Locator, text: string): Promise<void> {
  const field = panel.getByRole('textbox', { name: 'New task' })
  await field.fill(text)
  await field.press('Enter')
  await expect(field).toHaveValue('')
}

test('Tonight: add, order, change and remove tasks; nothing starts by itself', async ({
  orcaPage
}) => {
  const panel = await openTonight(orcaPage)
  const start = panel.getByRole('button', { name: 'Start', exact: true })
  const texts = panel.locator('.kin-night-text')
  await expect(panel.getByText('Nothing for tonight')).toBeVisible()
  await expect(start).toBeDisabled()

  for (const text of ['Sort the photos', 'Write three posts', 'Check the menu']) {
    await addTask(panel, text)
  }
  await expect(texts).toHaveText(['Sort the photos', 'Write three posts', 'Check the menu'])
  await expect(panel.getByRole('tab', { name: 'Tonight' })).toContainText('3')
  await expect(panel.locator('.kin-inbox-big')).toHaveText('3tasks for tonight')

  const last = panel.locator('.kin-night-row').nth(2)
  await last.getByRole('button', { name: 'Move up' }).click()
  await expect(texts).toHaveText(['Sort the photos', 'Check the menu', 'Write three posts'])

  const first = panel.locator('.kin-night-row').first()
  await expect(first.getByRole('button', { name: 'Move up' })).toBeDisabled()
  await first.getByRole('button', { name: 'Change' }).click()
  const change = panel.getByRole('textbox', { name: 'Change the task' })
  await expect(change).toHaveValue('Sort the photos')
  await change.fill('Sort the photos by date')
  await panel.getByRole('button', { name: 'Save' }).click()
  await expect(texts.first()).toHaveText('Sort the photos by date')

  await last.getByRole('button', { name: 'Remove' }).click()
  await expect(texts).toHaveText(['Sort the photos by date', 'Check the menu'])

  const most = panel.getByRole('group', { name: 'Most tasks a night' })
  await most.getByRole('button', { name: 'Fewer' }).click()
  await expect(most).toHaveText('4')

  // The list is still there after the panel was closed, and no chat started.
  await panel.getByRole('button', { name: 'Close' }).click()
  await orcaPage.locator('.kin-tools').getByRole('button', { name: 'For you' }).click()
  await panel.getByRole('tab', { name: 'Tonight' }).click()
  await expect(texts).toHaveCount(2)
  await expect(panel.locator('.kin-night-row.is-queued')).toHaveCount(2)
  await expect(start).toBeEnabled()
})

test('Tonight: one task after the other, and Stop', async ({ orcaPage }) => {
  test.setTimeout(180_000)
  const panel = await openTonight(orcaPage)
  const activeTab = await orcaPage.evaluate(() => window.__store!.getState().activeTabId)
  await addTask(panel, 'say:The photos are sorted.')
  await addTask(panel, 'ask-permission: build the page')
  await addTask(panel, 'say:Never started.')

  await panel.getByRole('button', { name: 'Start', exact: true }).click()
  const running = panel.locator('.kin-night-row.is-running')
  await expect(running).toHaveCount(1)
  await expect(running.locator('.kin-night-text')).toHaveText('say:The photos are sorted.')

  const done = panel.locator('.kin-night-row.is-done')
  await expect(done).toHaveCount(1, { timeout: 90_000 })
  await expect(done).toContainText('Done at')
  await expect(running.locator('.kin-night-text')).toHaveText('ask-permission: build the page')
  // The user's own tab stays in front.
  expect(await orcaPage.evaluate(() => window.__store!.getState().activeTabId)).toBe(activeTab)

  await panel.getByRole('button', { name: 'Stop', exact: true }).click()
  await expect(panel.getByText('No new task starts. The open chat goes on.')).toBeVisible()
  await expect(panel.locator('.kin-night-row.is-queued')).toHaveCount(1)

  await done.getByRole('button', { name: 'Open the chat' }).click()
  await expect(panel).toBeHidden()
  expect(await orcaPage.evaluate(() => window.__store!.getState().activeTabId)).not.toBe(activeTab)
})
