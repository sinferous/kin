// Kin calendar: sign in, then add, change, move and delete events. A stand-in on this PC answers in
// place of Google, so no request goes to Google and no real calendar is in use.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import type { ElectronApplication, Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import { KinGoogleStandIn } from '../../../src/main/kin/google/testing/kin-google-stand-in.test-fixture'
import { test } from '../desktop/electron-fixtures/orca-app'
import { createRestartSession } from '../desktop/electron-fixtures/orca-restart'

const EVENTS = 'https://www.googleapis.com/auth/calendar.events'
const GUESTS = [
  { email: 'me@example.com', self: true },
  { email: 'ana@example.com' },
  { email: 'ben@example.com' }
]

/** Never today: an event in the next 10 minutes would show a real Windows notification. */
function day(daysAhead: number, hour = 0): number {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead, hour).getTime()
}
const dateField = (at: number): string => {
  const date = new Date(at)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const calendarOf = (page: Page): Locator => page.locator('.kin-today').getByLabel('Calendar')
const rowOf = (page: Page, title: string): Locator =>
  calendarOf(page).locator('.kin-cal-event', { hasText: title })
const openedPages = (app: ElectronApplication): Promise<string[]> =>
  app.evaluate(() => (globalThis as unknown as { kinOpened: string[] }).kinOpened)

/** The user picks the app file, and Google's page in the browser sends them back to Kin. */
async function signIn(app: ElectronApplication, page: Page, userDataDir: string): Promise<void> {
  const file = path.join(userDataDir, 'kin', 'made-up-google-app.json')
  mkdirSync(path.dirname(file), { recursive: true })
  const made = { client_id: 'kin-test.apps.googleusercontent.com', client_secret: 'TEST-ONLY' }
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
  await calendarOf(page).getByRole('button', { name: 'Connect Google Calendar' }).click()
  await expect(calendarOf(page).getByRole('button', { name: 'Add an event' })).toBeVisible({
    timeout: 15_000
  })
}

test('Calendar: sign in, add, change, move and delete', async () => {
  const google = await new KinGoogleStandIn().start()
  // The user leaves out the tasks, so Kin offers them.
  google.allows = EVENTS
  const session = createRestartSession(test.info(), { KIN_GOOGLE_STAND_IN: google.url })
  const { app, page } = await session.launch()
  try {
    const calendar = calendarOf(page)
    await signIn(app, page, session.userDataDir)
    await expect(calendar.getByText(/^Nothing planned until /)).toBeVisible()
    const offer = calendar.getByText('Kin can show your Google Tasks here.')
    await expect(offer).toBeVisible()
    await calendar.getByRole('button', { name: 'Not now' }).click()
    await expect(offer).toBeHidden()

    await calendar.getByRole('button', { name: 'Add an event' }).click()
    const form = calendar.getByRole('form', { name: 'New event' })
    await expect(form.getByRole('button', { name: 'Add' })).toBeDisabled()
    await form.getByLabel('Title').fill('Lunch with Ana')
    await form.getByRole('button', { name: 'Tomorrow' }).click()
    await form.getByLabel('Starts').fill('13:00')
    await expect(form.getByLabel('Ends')).toHaveValue('14:00')
    await form.getByLabel('Place').fill('Cafe on the corner')
    await form.getByRole('button', { name: 'Add' }).click()
    const lunch = rowOf(page, 'Lunch with Ana')
    await expect(lunch).toContainText('1:00 PM')
    await expect(form).toBeHidden()
    expect(google.mails).toEqual([])

    // A move of the start moves the end too.
    await lunch.getByRole('button').click()
    const change = calendar.getByRole('form', { name: 'Change Lunch with Ana' })
    await expect(change.getByLabel('Day')).toHaveValue(dateField(day(1)))
    await expect(change.getByLabel('Place')).toHaveValue('Cafe on the corner')
    await change.getByRole('button', { name: '1 hour later' }).click()
    await change.getByLabel('Title').fill('Late lunch')
    await change.getByRole('button', { name: 'Save' }).click()
    const late = rowOf(page, 'Late lunch')
    await expect(late).toContainText('2:00 PM')
    const [saved] = [...google.events.values()]
    expect(saved).toMatchObject({
      summary: 'Late lunch',
      location: 'Cafe on the corner',
      start: { dateTime: new Date(day(1, 14)).toISOString() },
      end: { dateTime: new Date(day(1, 15)).toISOString() }
    })

    // Kin asks before it deletes.
    await late.getByRole('button').click()
    await calendar.getByRole('button', { name: 'Delete' }).click()
    const question = calendar.getByRole('alertdialog', { name: 'Delete Late lunch?' })
    await expect(question).toContainText('Tomorrow, 2:00 PM to 3:00 PM')
    await question.getByRole('button', { name: 'Keep' }).click()
    await expect(late).toBeVisible()
    await late.getByRole('button').click()
    await calendar.getByRole('button', { name: 'Delete' }).click()
    await question.getByRole('button', { name: 'Delete' }).click()
    await expect(late).toBeHidden()
    expect(google.events.get(saved.id)?.status).toBe('cancelled')
  } finally {
    await session.dispose(app)
    await google.stop()
  }
})

test('Calendar: guests, repeats, other people and a change at the same time', async () => {
  const google = await new KinGoogleStandIn().start()
  const weekly = { summary: 'Team call', recurringEventId: 'weekly', attendees: GUESTS }
  google.put('weekly_1', day(1, 10), weekly)
  google.put('weekly_2', day(8, 10), weekly)
  google.put('visit', day(2, 15), {
    summary: 'Visit to the printer',
    organizer: { email: 'ana@example.com' },
    attendees: GUESTS
  })
  google.put('birthday', day(3), {
    summary: 'Birthday of Ben',
    eventType: 'birthday',
    start: { date: dateField(day(3)) },
    end: { date: dateField(day(4)) }
  })
  const session = createRestartSession(test.info(), { KIN_GOOGLE_STAND_IN: google.url })
  const { app, page } = await session.launch()
  try {
    const calendar = calendarOf(page)
    await signIn(app, page, session.userDataDir)
    await expect(calendar.locator('.kin-cal-event')).toHaveCount(4)

    // Only this one changes, and nobody gets an email without a tick.
    const call = rowOf(page, 'Team call').first()
    await call.getByRole('button').click()
    const form = calendar.getByRole('form', { name: 'Change Team call' })
    await expect(form.getByText('This event repeats. Only this one changes.')).toBeVisible()
    await expect(form.getByRole('checkbox', { name: 'Email the 2 guests' })).not.toBeChecked()
    await form.getByLabel('Starts').fill('11:30')
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(call).toContainText('11:30 AM')
    await expect(rowOf(page, 'Team call').nth(1)).toContainText('10:00 AM')
    expect(google.mails).toEqual([])
    await call.getByRole('button').click()
    await form.getByLabel('Place').fill('Room 2')
    await form.getByRole('checkbox', { name: 'Email the 2 guests' }).click()
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(form).toBeHidden()
    expect(google.mails).toEqual([{ event: 'weekly_1', to: 'all' }])

    // Somebody changes it while the form is open.
    await call.getByRole('button').click()
    await form.getByLabel('Title').fill('Team call, short')
    google.put('weekly_1', day(1, 16), { ...weekly, summary: 'Team call moved by Ben' })
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(form.getByRole('alert')).toContainText('Kin did not save your change.')
    expect(google.events.get('weekly_1')?.summary).toBe('Team call moved by Ben')
    await form.getByRole('button', { name: 'Show the new version' }).click()
    const latest = calendar.getByRole('form', { name: 'Change Team call moved by Ben' })
    await expect(latest.getByLabel('Starts')).toHaveValue('16:00')
    await latest.getByRole('button', { name: 'Cancel' }).click()

    // The event of somebody else: only off the own calendar.
    await rowOf(page, 'Visit to the printer').getByRole('button').click()
    const card = calendar.getByRole('group', { name: 'Visit to the printer' })
    await expect(card).toContainText('Somebody else made this event')
    await card.getByRole('button', { name: 'Remove' }).click()
    const question = calendar.getByRole('alertdialog', { name: 'Remove Visit to the printer?' })
    await expect(question).toContainText('The other people keep it. Kin sends no email.')
    await question.getByRole('button', { name: 'Remove' }).click()
    await expect(rowOf(page, 'Visit to the printer')).toBeHidden()

    // An event of Google itself: only a link.
    await rowOf(page, 'Birthday of Ben').getByRole('button').click()
    const birthday = calendar.getByRole('group', { name: 'Birthday of Ben' })
    await expect(birthday.getByRole('button', { name: 'Remove' })).toHaveCount(0)
    await birthday.getByRole('button', { name: 'Open in Google Calendar' }).click()
    await expect
      .poll(() => openedPages(app))
      .toContain('https://www.google.com/calendar/event?eid=birthday')
    await birthday.getByRole('button', { name: 'Close' }).click()

    // A day that the list does not show.
    await calendar.getByRole('button', { name: 'Add an event' }).click()
    const far = calendar.getByRole('form', { name: 'New event' })
    await far.getByLabel('Title').fill('Holiday')
    await far.getByRole('radio', { name: 'All day' }).click()
    await far.getByLabel('First day').fill(dateField(day(90)))
    await far.getByLabel('Last day').fill(dateField(day(95)))
    await far.getByRole('button', { name: 'Add' }).click()
    await expect(calendar.getByRole('status')).toContainText('This list shows today until')
    expect([...google.events.values()].at(-1)).toMatchObject({
      start: { date: dateField(day(90)) },
      end: { date: dateField(day(96)) }
    })
    expect(google.mails).toHaveLength(1)
  } finally {
    await session.dispose(app)
    await google.stop()
  }
})
