// Kin inbox: the button counts the chats that wait, the panel shows what each one asks, and
// nothing is sent or lost without the user.
import type { Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { ensureTerminalVisible } from '../desktop/renderer-probes/store'

const PLAN =
  '## Plan for the site\n\n1. Read the brief\n2. Build the page\n\nRisk: the photos are not final.\n\nType `go` to start.'
const CODE = 'The guard stopped one command.\n\nReply with `OK-AB23` to allow it once.'

/** The test terminal reports a finished turn with this last message, as an agent would. */
async function chatSays(page: Page, message: string): Promise<void> {
  await page.evaluate((lastAssistantMessage) => {
    const state = window.__store!.getState()
    const worktreeId = state.activeWorktreeId!
    const tabId = state.activeTabId!
    const leafId = state.terminalLayoutsByTabId[tabId]!.activeLeafId!
    state.setAgentStatus(
      `${tabId}:${leafId}`,
      { state: 'working', agentType: 'claude', prompt: 'test' },
      'Test chat',
      undefined,
      { worktreeId }
    )
    state.setAgentStatus(
      `${tabId}:${leafId}`,
      { state: 'done', agentType: 'claude', prompt: 'test', lastAssistantMessage },
      'Test chat',
      undefined,
      { worktreeId }
    )
  }, message)
}

test('For you: a plan waits, and "Go" never gets lost', async ({ orcaPage }) => {
  await ensureTerminalVisible(orcaPage, 30_000)
  const button = orcaPage.locator('.kin-tools').getByRole('button', { name: 'For you' })
  await expect(button.locator('.kin-badge')).toHaveCount(0)

  await chatSays(orcaPage, PLAN)
  await expect(button.locator('.kin-badge')).toHaveText('1')

  await button.click()
  const panel = orcaPage.getByRole('complementary', { name: 'For you' })
  const row = panel.locator('.kin-inbox-row')
  await expect(row).toHaveCount(1)
  await expect(row.locator('.kin-inbox-kind')).toHaveText('Plan')
  // The first row opens by itself.
  await expect(row.locator('.kin-inbox-toggle')).toHaveAttribute('aria-expanded', 'true')
  await expect(row.getByText('Risk: the photos are not final.')).toBeVisible()

  // The test terminal is a plain shell: the text cannot arrive. Kin says so and keeps the row.
  await row.getByRole('button', { name: 'Go', exact: true }).click()
  await expect(row.getByRole('status')).toBeVisible({ timeout: 20_000 })
  await expect(row).toHaveCount(1)
})

test('For you: a safety code, a chat that moves on, put away and close', async ({ orcaPage }) => {
  await ensureTerminalVisible(orcaPage, 30_000)
  const button = orcaPage.locator('.kin-tools').getByRole('button', { name: 'For you' })
  const panel = orcaPage.getByRole('complementary', { name: 'For you' })
  const row = panel.locator('.kin-inbox-row')

  await chatSays(orcaPage, CODE)
  await button.click()
  await expect(row.locator('.kin-inbox-kind')).toHaveText('Safety code')
  // The first row opens by itself.
  await expect(row.locator('.kin-inbox-toggle')).toHaveAttribute('aria-expanded', 'true')
  await expect(row.getByRole('button', { name: 'Send OK-AB23' })).toBeVisible()

  // The chat asks something new: the old code button is gone.
  await chatSays(orcaPage, PLAN)
  await expect(row.locator('.kin-inbox-kind')).toHaveText('Plan')
  await expect(panel.getByRole('button', { name: 'Send OK-AB23' })).toHaveCount(0)

  await row.getByRole('button', { name: 'Put away' }).click()
  await expect(row).toHaveCount(0)
  await expect(panel.getByText('Nobody waits for you')).toBeVisible()
  await expect(button.locator('.kin-badge')).toHaveCount(0)

  await orcaPage.keyboard.press('Escape')
  await expect(panel).toBeHidden()
})
