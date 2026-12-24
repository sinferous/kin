// Kin morning card: on top of the Today column after a night or a long absence. It shows what
// finished, what needs the user, and the day. The profile is prepared as Kin leaves it.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { test } from '../desktop/electron-fixtures/orca-app'
import { createRestartSession } from '../desktop/electron-fixtures/orca-restart'

const HOUR = 60 * 60_000

/** The last sign of the user was a day ago: long enough, also when nobody uses this PC now. */
function leaveAlone(userDataDir: string, files: Record<string, object> = {}): void {
  const folder = path.join(userDataDir, 'kin')
  mkdirSync(folder, { recursive: true })
  const presence = { seen: Date.now() - 24 * HOUR, away: null, back: 0 }
  for (const [name, body] of Object.entries({ 'presence.json': presence, ...files })) {
    writeFileSync(path.join(folder, name), JSON.stringify({ version: 1, ...body }))
  }
}

const task = (id: string, text: string, more: object): object => ({
  id,
  text,
  workspace: 'gone',
  addedAt: 1,
  startedAt: Date.now() - 4 * HOUR,
  endedAt: Date.now() - 3 * HOUR,
  ...more
})

const cardOf = (page: Page): Locator => page.locator('.kin-today .kin-morning')

test('Morning card: what needs you, what is done, and the day', async () => {
  const session = createRestartSession(test.info())
  leaveAlone(session.userDataDir, {
    'night.json': {
      max: 5,
      since: Date.now() - 5 * HOUR,
      run: null,
      tasks: [
        task('a', 'Sort the photos by date', { state: 'done' }),
        task('b', 'Build the page for the open day', {
          state: 'stuck',
          why: 'Asks for your permission'
        }),
        task('c', 'Write three posts', { state: 'done' }),
        task('d', 'Look for broken links', { state: 'failed', why: 'The workspace is gone' }),
        task('e', 'Check the menu', { state: 'done' }),
        task('f', 'Make the price list', { state: 'done' })
      ]
    },
    'reminders.json': {
      reminders: [
        {
          id: 'r',
          title: 'Send the invoice',
          dueAt: Date.now() - HOUR,
          kind: 'deadline',
          repeat: 'none',
          createdAt: 1,
          doneAt: null,
          firedOffsets: [24 * HOUR, HOUR, 0]
        }
      ]
    }
  })
  let { app, page } = await session.launch()
  try {
    const card = cardOf(page)
    await expect(card.getByRole('heading')).toHaveText(/^(Good morning|Welcome back)$/, {
      timeout: 30_000
    })
    await expect(card.locator('.kin-morning-counts')).toHaveText('2 need you4 done')
    // What needs the user comes first.
    await expect(card.locator('.kin-morning-title')).toHaveText([
      'Build the page for the open day',
      'Look for broken links',
      'Sort the photos by date',
      'Write three posts'
    ])
    await expect(card.getByText('Asks for your permission')).toBeVisible()
    await expect(card.locator('.kin-morning-day')).toHaveText('1 late')
    await card.getByRole('button', { name: '2 more' }).click()
    await expect(card.locator('.kin-morning-title')).toHaveCount(6)

    // Its chat is closed, so the row opens the list of the night.
    await card.getByRole('button', { name: /Build the page/ }).click()
    const panel = page.getByRole('complementary', { name: 'For you' })
    await expect(panel.getByRole('tab', { name: 'Tonight' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    await panel.getByRole('button', { name: 'Close' }).click()

    // A closed column says that there is a card.
    const today = page.locator('.kin-tools').getByRole('button', { name: 'Today' })
    await today.click()
    await expect(card).toBeHidden()
    await expect(today.locator('.kin-badge')).toBeVisible()
    await today.click()

    await card.getByRole('button', { name: 'Put the card away' }).click()
    await expect(card).toBeHidden()
    await session.close(app)
    ;({ app, page } = await session.launch())
    await expect(page.locator('.kin-today')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('.kin-today').getByText('Send the invoice')).toBeVisible()
    await expect(cardOf(page)).toBeHidden()
  } finally {
    await session.dispose(app)
  }
})

test('Morning card: a quiet night', async () => {
  const session = createRestartSession(test.info())
  leaveAlone(session.userDataDir)
  const { app, page } = await session.launch()
  try {
    const card = cardOf(page)
    await expect(card.getByText('Nothing waits for you.')).toBeVisible({ timeout: 30_000 })
    await expect(card.locator('.kin-morning-since')).toHaveText(
      /^Since yesterday, \d{1,2}:\d{2} (AM|PM)$/
    )
    await expect(card.locator('.kin-morning-day')).toHaveText('Nothing due')
  } finally {
    await session.dispose(app)
  }
})
