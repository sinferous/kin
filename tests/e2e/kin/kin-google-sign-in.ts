// Kin: signs in to the stand-in for Google, for the screen tests of the calendar and the tasks. No
// request goes to Google, and no real account is in use.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ElectronApplication, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'

/** The start of an hour, some days from today. */
export function dayAt(daysAhead: number, hour = 0): number {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead, hour).getTime()
}

/** What a date field has, and what Google calls a day. */
export function dateField(at: number): string {
  const date = new Date(at)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** The web pages that Kin opened in the browser. */
export const openedPages = (app: ElectronApplication): Promise<string[]> =>
  app.evaluate(() => (globalThis as unknown as { kinOpened: string[] }).kinOpened)

/** The user picks the app file, and Google's page in the browser sends them back to Kin. */
export async function signInToGoogle(
  app: ElectronApplication,
  page: Page,
  userDataDir: string
): Promise<void> {
  const file = path.join(userDataDir, 'kin', 'made-up-google-app.json')
  mkdirSync(path.dirname(file), { recursive: true })
  const made = { client_id: '123456-kin.apps.googleusercontent.com', client_secret: 'TEST-ONLY' }
  writeFileSync(file, JSON.stringify({ installed: made }))
  await expect(page.locator('.kin-today')).toBeVisible({ timeout: 30_000 })
  await app.evaluate(({ dialog, shell }, picked) => {
    const opened: string[] = []
    Object.assign(globalThis, { kinOpened: opened })
    dialog.showOpenDialog = (async () => ({
      canceled: false,
      filePaths: [picked]
    })) as typeof dialog.showOpenDialog
    shell.openExternal = async (url) => {
      opened.push(url)
      if (url.startsWith('http://127.0.0.1:')) {
        await fetch(url)
      }
    }
  }, file)
  const calendar = page.locator('.kin-today').getByLabel('Calendar')
  await calendar.getByRole('button', { name: 'Connect Google Calendar' }).click()
  await expect(calendar.getByRole('button', { name: 'Add an event' })).toBeVisible({
    timeout: 15_000
  })
}
