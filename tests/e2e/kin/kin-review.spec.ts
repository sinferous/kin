// Kin review tray: the designs that Iris checked, one at a time, with her verdict and the answer
// that goes back to the chat.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { ensureTerminalVisible } from '../desktop/renderer-probes/store'

const SESSION = '0f0e0d0c-1111-4222-8333-444455556666'
const PICTURES = ['mobile/assets/icon.png', 'docs/site/public/docs/privacy-toggle.png']
const PROBLEM = 'The date is 14 px high. Correction: make it 28 px.'
const OTHER_PROBLEM = 'The logo is cut on the left side.'

/** Writes what Iris writes, in the made-up home folder of the test. */
async function irisChecked(app: ElectronApplication): Promise<void> {
  const home = await app.evaluate(({ app: electron }) => electron.getPath('home'))
  const folder = path.join(home, 'designs')
  const state = path.join(home, '.claude', 'iris', 'state')
  mkdirSync(folder, { recursive: true })
  mkdirSync(state, { recursive: true })
  const files = PICTURES.map((source, i) => {
    const file = path.join(folder, `cover-${i + 1}.png`)
    copyFileSync(path.resolve(source), file)
    return file
  })
  const minute = (ago: number): string => {
    const at = new Date(Date.now() - ago * 60_000)
    const local = new Date(at.getTime() - at.getTimezoneOffset() * 60_000)
    return local.toISOString().slice(0, 16).replace('T', ' ')
  }
  const rows = [
    {
      time: minute(9),
      files,
      verdict: 'FIX',
      problems: [`design1, ${PROBLEM}`, `design2, ${OTHER_PROBLEM}`],
      round: 3,
      session: SESSION
    },
    {
      time: minute(4),
      files: [path.join(folder, 'moved.png')],
      verdict: 'PASS',
      problems: [],
      round: 1,
      session: 'a-chat-that-is-closed'
    }
  ]
  writeFileSync(
    path.join(state, 'history.jsonl'),
    `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`
  )
}

async function chatIs(page: Page, state: 'working' | 'done'): Promise<void> {
  await page.evaluate(
    ({ id, next }) => {
      const store = window.__store!.getState()
      const tabId = store.activeTabId!
      const leafId = store.terminalLayoutsByTabId[tabId]!.activeLeafId!
      store.setAgentStatus(
        `${tabId}:${leafId}`,
        { state: next, agentType: 'claude', prompt: 'Make two covers' },
        'Covers',
        undefined,
        { worktreeId: store.activeWorktreeId! },
        // Without this, Kin would start the real agent to continue this session.
        { providerSession: { key: 'session_id', id }, terminalResumeEligible: false }
      )
    },
    { id: SESSION, next: state }
  )
}

test('Review: look at a design, write a correction, and keep it when the chat does not get it', async ({
  orcaPage,
  electronApp
}) => {
  await ensureTerminalVisible(orcaPage, 30_000)
  const button = orcaPage.locator('.kin-tools').getByRole('button', { name: 'For you' })
  const panel = orcaPage.getByRole('complementary', { name: 'For you' })
  const heading = panel.getByRole('heading')

  // The chat still corrects the covers: only the other design is ready.
  await chatIs(orcaPage, 'working')
  await irisChecked(electronApp)
  await expect(button.locator('.kin-badge')).toHaveText('1', { timeout: 15_000 })
  await chatIs(orcaPage, 'done')
  await expect(button.locator('.kin-badge')).toHaveText('2')

  // Nobody asks a question, so the panel opens on the designs.
  await button.click()
  await expect(panel.getByRole('tab', { name: /Review/ })).toHaveAttribute('aria-selected', 'true')
  await expect(panel.getByText('1 more')).toBeVisible()
  await panel.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(heading).toHaveText('cover-1.png')
  await expect(panel.getByText('Iris still sees problems')).toBeVisible()
  const picture = panel.getByRole('img', { name: 'cover-1.png' })
  await expect
    .poll(() => picture.evaluate((img) => (img as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)

  // Only the problems of the design on the screen. A click writes one in the correction.
  const field = panel.getByRole('textbox', { name: 'Your correction' })
  const fix = panel.getByRole('button', { name: 'Fix', exact: true })
  await expect(fix).toBeDisabled()
  await panel.getByRole('button', { name: PROBLEM }).click()
  await expect(field).toHaveValue(PROBLEM)
  await expect(panel.getByText(OTHER_PROBLEM)).toHaveCount(0)
  await panel.locator('.kin-review-others').getByRole('button', { name: 'cover-2.png' }).click()
  await expect(heading).toHaveText('cover-2.png')
  await expect(panel.getByText(OTHER_PROBLEM)).toBeVisible()
  await expect(panel.getByRole('button', { name: PROBLEM })).toHaveCount(0)
  await expect(field).toHaveValue('')
  await field.fill('Less red')

  // An approve would lose the written corrections.
  await panel.getByRole('button', { name: 'Approve 2 designs' }).click()
  await expect(panel.getByRole('status')).toContainText('You wrote a correction')

  // The test terminal is a plain shell: the text cannot arrive. Kin says so and keeps everything.
  await fix.click()
  await expect(panel.getByRole('status')).toContainText(/chat is closed|did not arrive/, {
    timeout: 20_000
  })
  await expect(heading).toHaveText('cover-2.png')
  await expect(field).toHaveValue('Less red')
})

test('Review: a moved file of a closed chat, put away and close', async ({
  orcaPage,
  electronApp
}) => {
  await ensureTerminalVisible(orcaPage, 30_000)
  const button = orcaPage.locator('.kin-tools').getByRole('button', { name: 'For you' })
  const panel = orcaPage.getByRole('complementary', { name: 'For you' })
  await chatIs(orcaPage, 'done')
  await irisChecked(electronApp)
  await expect(button.locator('.kin-badge')).toHaveText('2', { timeout: 15_000 })

  await button.click()
  await panel.getByRole('button', { name: 'Put away' }).click()
  await expect(panel.getByRole('heading')).toHaveText('moved.png')
  await expect(panel.getByText('This file was moved or deleted.')).toBeVisible()
  await expect(panel.getByText('Iris found no problems')).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Approve' })).toBeDisabled()

  await panel.getByRole('button', { name: 'Put away' }).click()
  await expect(panel.getByText('Nothing to review')).toBeVisible()
  await expect(button.locator('.kin-badge')).toHaveCount(0)
  await orcaPage.keyboard.press('Escape')
  await expect(panel).toBeHidden()
})
