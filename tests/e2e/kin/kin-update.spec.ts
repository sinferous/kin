// Kin one-click update: "Update ready" comes from the build folder. Kin shows what is new and which
// chats work, checks a copy of the installer, and closes for it. A dry run: nothing is installed.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ElectronApplication, Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { getElectronProcessForE2E } from '../desktop/electron-fixtures/electron-process-handle'
import { waitForExit } from '../desktop/electron-fixtures/electron-process-shutdown'
import { createRestartSession } from '../desktop/electron-fixtures/orca-restart'
import { getTerminalContent } from '../terminal/layout/terminal-pane-identity'
import { execInTerminal, waitForTerminalOutput } from '../terminal/layout/terminal-pane-operations'
import {
  bootstrapFirstLaunch,
  bootstrapRestoredLaunch,
  seededRepoPathOrSkip
} from '../terminal/retention/terminal-restart-persistence'
import { comeBackToKin, createKinTestBuild, type KinTestBuild } from './kin-update-build'

const HOUR = 3_600_000
const FIXTURES = path.join(process.cwd(), 'tests', 'e2e', 'fixtures')

const pill = (page: Page): Locator => page.locator('.kin-topbar .kin-update-pill')
const panelOf = (page: Page): Locator => page.locator('.kin-update')

const readJson = (file: string): Record<string, unknown> =>
  JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>

/** Presses the button and waits until Kin is closed. */
async function updateAndClose(app: ElectronApplication, page: Page, name: string): Promise<void> {
  // Not Playwright's "close": the program that keeps the terminals holds the same output pipe.
  const closed = waitForExit(getElectronProcessForE2E(app), 30_000)
  await panelOf(page).getByRole('button', { name }).click({ noWaitAfter: true })
  expect(await closed, 'Kin closes by itself').toBe(true)
}

/** What a real run would start. The copy must be the whole installer. */
function expectInstallerStart(userDataDir: string, build: KinTestBuild): void {
  const copy = path.join(userDataDir, 'kin', 'update', 'Kin-Setup.exe')
  expect(readJson(path.join(userDataDir, 'kin', 'update-dry-run.json'))).toMatchObject({
    file: copy,
    args: ['--updated', '--force-run']
  })
  expect(readFileSync(copy).equals(build.bytes)).toBe(true)
}

test('Update: find a new build, refuse a damaged file, then close for the installer', async () => {
  test.setTimeout(300_000)
  const build = createKinTestBuild()
  const session = createRestartSession(test.info(), build.env)
  let app: ElectronApplication | undefined
  try {
    const mine = Date.now() - 30 * HOUR
    const newer = Date.now() - 60_000
    build.thisKinIs(mine)
    const first = await session.launch()
    app = first.app
    const { page } = first

    // Settings say where Kin looks. There is no build yet.
    await page.locator('.kin-tools').getByRole('button', { name: 'Settings' }).click()
    await expect(page.getByText('Folder with new builds')).toBeVisible()
    await expect(page.getByText('There is no installer in this folder now.')).toBeVisible()
    await expect(page.getByText('from a1b2c3d4e5f6.')).toBeVisible()
    await expect(pill(page)).toHaveCount(0)

    build.release(newer, [
      { at: newer - 1000, kind: 'new', text: 'Google Tasks in Today' },
      { at: newer - 2000, kind: 'fix', text: 'The clock goes on after midnight' },
      ...Array.from({ length: 8 }, (_, i) => ({
        at: newer - 3000 - i,
        kind: 'new' as const,
        text: `A longer line about change number ${i + 1}, as a real commit has it`
      })),
      { at: mine - 1000, kind: 'new', text: 'This one is in your Kin' }
    ])
    await comeBackToKin(app)
    await expect(pill(page)).toHaveText('Update ready')
    await expect(page.getByText('A new build is ready.')).toBeVisible()

    // Off and on again, and another folder.
    await page.getByRole('button', { name: 'Turn off' }).click()
    await expect(page.getByText('Off. Kin does not look for new builds.')).toBeVisible()
    await expect(pill(page)).toHaveCount(0)
    await app.evaluate(({ dialog }, folder) => {
      dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [folder] })
    }, build.root)
    await page.getByRole('button', { name: 'Choose', exact: true }).click()
    await expect(page.getByText(build.root, { exact: true })).toBeVisible()
    await expect(page.getByText('There is no installer in this folder now.')).toBeVisible()
    await page.getByRole('button', { name: 'Turn off' }).click()
    await page.getByRole('button', { name: 'Turn on' }).click()
    await expect(page.getByText(build.folder, { exact: true })).toBeVisible()

    await pill(page).click()
    const panel = panelOf(page)
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('10 changes in the new Kin')
    await expect(panel.getByRole('listitem')).toHaveCount(8)
    await expect(panel).toContainText('and 2 more')
    await expect(panel).toContainText('Google Tasks in Today')
    await expect(panel).toContainText('Repaired')
    await expect(panel).not.toContainText('This one is in your Kin')
    await expect(panel).not.toContainText('chat still works')
    await panel.getByRole('button', { name: 'Later' }).click()
    await expect(panel).toBeHidden()

    // A build that still runs: the file is there, but not whole.
    writeFileSync(build.installer, build.bytes.subarray(0, 5_000_000))
    await pill(page).click()
    await panel.getByRole('button', { name: 'Update and restart' }).click()
    await expect(panel.getByRole('status')).toHaveText(
      'This installer is not complete. A build may still run. Try again in a few minutes.'
    )
    expect(existsSync(path.join(session.userDataDir, 'kin', 'update', 'Kin-Setup.exe'))).toBe(false)
    await expect(pill(page)).toHaveText('Update ready')

    writeFileSync(build.installer, build.bytes)
    await updateAndClose(app, page, 'Try again')
    await session.close(app)
    expectInstallerStart(session.userDataDir, build)

    // The old Kin starts again: the installer did not do its work, and Kin says so.
    const second = await session.launch()
    app = second.app
    await expect(pill(second.page)).toHaveText('Update ready')
    await pill(second.page).click()
    await expect(panelOf(second.page).getByRole('status')).toHaveText(
      'The last update did not finish. This is still the old Kin. Try again.'
    )
    await session.close(app)

    // The new Kin starts: nothing waits.
    build.thisKinIs(newer)
    const third = await session.launch()
    app = third.app
    await third.page.locator('.kin-tools').getByRole('button', { name: 'Settings' }).click()
    await expect(third.page.getByText('You have the newest build.')).toBeVisible()
    await expect(pill(third.page)).toHaveCount(0)
  } finally {
    await session.dispose(app)
    build.remove()
  }
})

/** A program that stands in for `claude` in a normal chat. It writes down each of its starts. */
function normalChatCommand(folder: string): { command: string; starts: () => number[] } {
  const log = path.join(folder, 'starts.jsonl')
  const stub = path.join(FIXTURES, 'structured-claude-stub.cjs')
  const windows = process.platform === 'win32'
  const command = path.join(folder, windows ? 'stand-in-chat.cmd' : 'stand-in-chat.sh')
  writeFileSync(
    command,
    windows
      ? `@echo off\r\nnode "${stub}" "${log}" %*\r\n`
      : `#!/bin/sh\nexec node "${stub}" "${log}" "$@"\n`,
    { mode: 0o755 }
  )
  // Kin also starts it to read its version and its models. Only a chat has a session.
  const starts = (): number[] =>
    readFileSync(log, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as { pid: number; args: string[] })
      .filter(({ args }) => args.some((arg) => /^--(session-id|resume)\b/.test(arg)))
      .map(({ pid }) => pid)
  return { command, starts }
}

function runs(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

test('Update: a chat in a terminal and a normal chat go on while Kin restarts', async () => {
  test.setTimeout(300_000)
  const repo = seededRepoPathOrSkip()
  const build = createKinTestBuild()
  const session = createRestartSession(test.info(), build.env)
  let app: ElectronApplication | undefined
  try {
    build.thisKinIs(Date.now() - 30 * HOUR)
    build.release(Date.now() - 60_000, [])
    const chat = normalChatCommand(build.root)
    const first = await session.launch()
    app = first.app
    const { page } = first
    const { worktreeId, ptyId } = await bootstrapFirstLaunch(page, repo)

    await execInTerminal(page, ptyId, `node "${path.join(FIXTURES, 'kin-stand-in-agent.cjs')}"`)
    await waitForTerminalOutput(page, 'Stand-in agent', 30_000)
    await execInTerminal(page, ptyId, 'slow:45 say:The menu is ready.')

    await page.evaluate(async (command) => {
      await window.__store!.getState().updateSettings({
        defaultTuiAgent: 'claude',
        agentCmdOverrides: { claude: command },
        nativeChatProviders: { claude: true },
        claudeCodeThemeSyncOffer: 'settled'
      })
    }, chat.command)
    await page.getByRole('button', { name: 'New tab', exact: true }).first().click()
    await page.getByText('Claude', { exact: true }).first().click({ timeout: 60_000 })
    const normal = page.locator('[data-native-chat-root="true"]')
    await normal.getByRole('textbox').click({ timeout: 60_000 })
    await page.keyboard.type('slow: write the price list')
    await normal.getByRole('button', { name: 'Send', exact: true }).click()

    await pill(page).click()
    const panel = panelOf(page)
    await expect(panel.getByRole('heading', { level: 2 })).toHaveText('A new Kin is ready')
    await expect(panel).toContainText('2 chats still work', { timeout: 30_000 })
    await expect(panel).toContainText('They go on while Kin restarts.')
    await expect.poll(chat.starts, { timeout: 30_000 }).toHaveLength(1)
    const [pid] = chat.starts()
    await updateAndClose(app, page, 'Update and restart')
    await session.close(app)
    expectInstallerStart(session.userDataDir, build)
    expect(runs(pid), 'the normal chat still runs').toBe(true)

    build.thisKinIs(Date.now())
    const second = await session.launch()
    app = second.app
    const again = second.page.locator('[data-native-chat-root="true"]')
    await expect(again).toContainText('Stub reply.', { timeout: 90_000 })
    // The same program answered: Kin did not start a second one.
    expect(chat.starts()).toEqual([pid])

    await second.page.locator('[data-tab-id]').first().click()
    await bootstrapRestoredLaunch(second.page, worktreeId)
    // The words come from the running program: the task itself has them only once, behind "say:".
    await expect
      .poll(
        async () => (await getTerminalContent(second.page)).split('The menu is ready.').length,
        {
          timeout: 60_000
        }
      )
      .toBeGreaterThan(2)
  } finally {
    await session.dispose(app)
    build.remove()
  }
})
