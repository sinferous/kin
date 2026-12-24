// Kin: a picture of each new screen, light and dark, in a large and a small window. The test also
// looks for text that is cut, covered or too faint. Everything in the profile is made up.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ElectronApplication, Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { KinGoogleStandIn } from '../../../src/main/kin/google/testing/kin-google-stand-in.test-fixture'
import { test } from '../desktop/electron-fixtures/orca-app'
import { createRestartSession } from '../desktop/electron-fixtures/orca-restart'
import {
  bootstrapFirstLaunch,
  seededRepoPathOrSkip
} from '../terminal/retention/terminal-restart-persistence'
import { dateField, dayAt, signInToGoogle } from './kin-google-sign-in'
import { irisChecked, SESSION } from './kin-iris-history'
import { lookFaults } from './kin-look-faults'
import { comeBackToKin, createKinTestBuild } from './kin-update-build'

const HOUR = 3_600_000
const SIZES = { large: [1600, 1000], small: [1100, 700] } as const

const PLAN =
  '## Plan for the site\n\n1. Read the brief\n2. Build the page for the open day\n3. Check it on a phone\n\nRisk: the photos are not final.\n\nType `go` to start.'
const CODE = 'The guard stopped one command.\n\nReply with `OK-AB23` to allow it once.'
const QUESTION = JSON.stringify({
  questions: [
    {
      header: 'Colour',
      question: 'Which colour do you want for the buttons of the menu?',
      multiSelect: false,
      options: [
        { label: 'Blue', description: 'The same blue as the logo' },
        { label: 'Green', description: 'It stands out more on the photos' }
      ]
    }
  ]
})

function prepare(userDataDir: string): void {
  const ended = (id: string, text: string, more: object): object => ({
    id,
    text,
    workspace: 'gone',
    addedAt: 1,
    startedAt: Date.now() - 4 * HOUR,
    endedAt: Date.now() - 3 * HOUR,
    ...more
  })
  const waits = (id: string, text: string): object => ({
    id,
    text,
    workspace: 'gone',
    addedAt: 1,
    state: 'queued'
  })
  const files = {
    'presence.json': { seen: Date.now() - 24 * HOUR, away: null, back: 0 },
    'night.json': {
      max: 5,
      since: Date.now() - 5 * HOUR,
      run: null,
      tasks: [
        ended('a', 'Sort the photos of the open day by date and by place', { state: 'done' }),
        ended('b', 'Build the page for the open day', {
          state: 'stuck',
          why: 'Asks for your permission'
        }),
        ended('c', 'Look for broken links', { state: 'failed', why: 'The workspace is gone' }),
        waits('d', 'Write three posts about the new menu, each with one photo and a short text'),
        waits('e', 'Make the price list')
      ]
    },
    'reminders.json': {
      reminders: [
        { id: 'r', title: 'Send the invoice', dueAt: Date.now() - HOUR, kind: 'deadline' },
        { id: 's', title: 'Order new menu cards', dueAt: dayAt(2, 11), kind: 'reminder' }
      ].map((r) => ({
        ...r,
        repeat: 'none',
        createdAt: 1,
        doneAt: null,
        firedOffsets: [24 * HOUR, HOUR, 0]
      }))
    }
  }
  const folder = path.join(userDataDir, 'kin')
  mkdirSync(folder, { recursive: true })
  for (const [name, body] of Object.entries(files)) {
    writeFileSync(path.join(folder, name), JSON.stringify({ version: 1, ...body }))
  }
}

function fillGoogle(google: KinGoogleStandIn): void {
  const guests = [{ email: 'me@example.com', self: true }, { email: 'ana@example.com' }]
  google.put('call_1', dayAt(1, 10), { summary: 'Team call', attendees: guests })
  google.put('printer', dayAt(1, 15), {
    summary: 'Visit to the printer to choose the paper for the new menu cards',
    location: 'Printing house, second floor'
  })
  google.put('lunch', dayAt(4, 13), { summary: 'Lunch with Ana' })
  const due = (days: number): { due: string } => ({ due: dateField(dayAt(days)) })
  google.putTask('My Tasks', 'Call the printer about the paper, the size and the price', due(0))
  google.putTask('My Tasks', 'Plan the site', { id: 'plan', ...due(3) })
  google.putTask('My Tasks', 'Choose the photos', { parent: 'plan', ...due(1) })
  google.putTask('Clients', 'Send the offer', due(-1))
}

/** Four chats in tabs of their own: a plan, a code, a question, and the chat of the designs. */
async function addChats(page: Page, worktreeId: string): Promise<void> {
  const rows = [
    { state: 'done', lastAssistantMessage: PLAN },
    { state: 'done', lastAssistantMessage: CODE },
    { state: 'waiting', toolName: 'AskUserQuestion', interactivePrompt: QUESTION },
    { state: 'done', session: SESSION }
  ] as const
  for (const row of rows) {
    const tabId = await page.evaluate(
      (id) => window.__store!.getState().createTab(id).id,
      worktreeId
    )
    const leafOf = (id: string): string | null =>
      window.__store!.getState().terminalLayoutsByTabId[id]?.activeLeafId ?? null
    await expect.poll(() => page.evaluate(leafOf, tabId), { timeout: 20_000 }).toBeTruthy()
    await page.evaluate(
      ({ tab, id, more }) => {
        const store = window.__store!.getState()
        const leaf = store.terminalLayoutsByTabId[tab]!.activeLeafId!
        const { session, ...status } = more as { session?: string; state: 'done' | 'waiting' }
        const base = { agentType: 'claude' as const, prompt: 'Make the site' }
        const set = (next: object): void =>
          store.setAgentStatus(
            `${tab}:${leaf}`,
            { ...base, ...next } as Parameters<typeof store.setAgentStatus>[1],
            'Chat',
            undefined,
            { worktreeId: id },
            {
              ...(session ? { providerSession: { key: 'session_id' as const, id: session } } : {}),
              terminalResumeEligible: false
            }
          )
        set({ state: 'working' })
        set(status)
      },
      { tab: tabId, id: worktreeId, more: row }
    )
  }
}

/** One screen in both themes and both sizes. */
async function look(
  app: ElectronApplication,
  page: Page,
  screen: string,
  parts: Locator[]
): Promise<void> {
  for (const [size, [width, height]] of Object.entries(SIZES)) {
    await app.evaluate(
      ({ BrowserWindow }, box) => {
        const window = BrowserWindow.getAllWindows()[0]
        if (window.isMaximized()) {
          window.unmaximize()
        }
        window.setContentSize(box.width, box.height)
      },
      { width, height }
    )
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width)
    for (const theme of ['light', 'dark'] as const) {
      await page.evaluate(
        (next) => window.__store!.getState().updateSettings({ theme: next }),
        theme
      )
      await expect
        .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
        .toBe(theme === 'dark')
      await parts[0].scrollIntoViewIfNeeded()
      // Colours and the panel move for a moment.
      await page.waitForTimeout(400)
      const name = `${screen}-${size}-${theme}`
      await page.screenshot({ path: test.info().outputPath(`look-${name}.png`) })
      for (const part of parts) {
        expect.soft(await lookFaults(part), name).toEqual([])
      }
    }
  }
}

test('Looks: each new screen, light and dark, large and small', async () => {
  test.setTimeout(300_000)
  const repo = seededRepoPathOrSkip()
  const google = await new KinGoogleStandIn().start()
  fillGoogle(google)
  const build = createKinTestBuild()
  const session = createRestartSession(test.info(), {
    ...build.env,
    KIN_GOOGLE_STAND_IN: google.url
  })
  prepare(session.userDataDir)
  build.thisKinIs(Date.now() - 30 * HOUR)
  const { app, page } = await session.launch()
  try {
    const { worktreeId } = await bootstrapFirstLaunch(page, repo)
    await signInToGoogle(app, page, session.userDataDir)
    const today = page.locator('.kin-today')
    const bar = page.locator('.kin-topbar')
    const round = page.locator('button[data-floating-terminal-toggle]')
    await expect(today.locator('.kin-task')).toHaveCount(4)
    await expect(today.locator('.kin-morning')).toBeVisible()

    await look(app, page, 'today', [today, bar])
    // The round button is beside the open column, not on it.
    const button = (await round.boundingBox())!
    expect(button.x + button.width).toBeLessThan((await today.boundingBox())!.x)

    const calendar = today.getByLabel('Calendar', { exact: true })
    await calendar.getByRole('button', { name: 'Add an event' }).click()
    await calendar.getByLabel('Title').fill('Lunch with Ana and the people of the printing house')
    await look(app, page, 'event', [calendar])
    await calendar.getByRole('button', { name: 'Cancel' }).click()
    const tasks = today.getByLabel('Tasks', { exact: true })
    await tasks.getByRole('button', { name: 'Add a task' }).click()
    await tasks.getByLabel('Title').fill('Book the room')
    await look(app, page, 'task', [tasks])
    await tasks.getByRole('button', { name: 'Cancel' }).click()

    await addChats(page, worktreeId)
    await irisChecked(app)
    const open = page.locator('.kin-tools').getByRole('button', { name: 'For you' })
    const panel = page.getByRole('complementary', { name: 'For you' })
    await expect(open.locator('.kin-badge')).toHaveText('5', { timeout: 15_000 })
    await open.click()
    await expect(panel.locator('.kin-inbox-row')).toHaveCount(3)
    // A pop-up card of Kin goes beside the panel, not on it.
    const card = page.locator('[data-sonner-toast]').first()
    await expect(card).toBeVisible()
    await look(app, page, 'waiting', [panel])
    await card.locator('[data-close-button]').click()
    await expect(page.locator('[data-sonner-toast]')).toHaveCount(0)
    await panel.locator('.kin-inbox-toggle').nth(2).click()
    await expect(panel.getByText('It stands out more on the photos')).toBeVisible()
    await look(app, page, 'question', [panel])
    await panel.getByRole('tab', { name: /Review/ }).click()
    await look(app, page, 'review', [panel])
    await panel.getByRole('tab', { name: 'Tonight' }).click()
    await look(app, page, 'tonight', [panel])
    await panel.getByRole('button', { name: 'Close' }).click()

    const newer = Date.now() - 60_000
    build.release(
      newer,
      [
        'One inbox for all chats that wait for you',
        'A review tray for the designs that Iris checked',
        'A list of tasks for the night',
        'Google Tasks in the Today column, with parts, notes and lists',
        'The clock goes on after midnight'
      ].map((text, i) => ({
        at: newer - i,
        kind: i === 4 ? ('fix' as const) : ('new' as const),
        text
      }))
    )
    await comeBackToKin(app)
    await page.locator('.kin-topbar .kin-update-pill').click()
    await look(app, page, 'update', [page.locator('.kin-update'), bar])
    await page.locator('.kin-update').getByRole('button', { name: 'Later' }).click()

    await page.locator('.kin-tools').getByRole('button', { name: 'Settings' }).click()
    const group = (title: string): Locator =>
      page.locator('[data-settings-group-body]').filter({ has: page.getByText(title) })
    await look(app, page, 'settings-update', [group('Folder with new builds')])
    await page.evaluate(() =>
      window.__store!.getState().openSettingsTarget({ pane: 'voice', repoId: null })
    )
    await look(app, page, 'settings-voice', [group('Talk key'), group('Read aloud key')])
    // Nothing asks for a star on GitHub.
    await expect(page.getByText('Enjoying Kin?')).toHaveCount(0)
  } finally {
    await session.dispose(app)
    build.remove()
    await google.stop()
  }
})
