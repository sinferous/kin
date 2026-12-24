// Kin tasks: Google Tasks in the Today column. A stand-in on this PC answers in place of Google.
import type { Locator, Page } from '@stablyai/playwright-test'
import { expect } from '@stablyai/playwright-test'
import {
  KinGoogleStandIn,
  refuse
} from '../../../src/main/kin/google/testing/kin-google-stand-in.test-fixture'
import { test } from '../desktop/electron-fixtures/orca-app'
import { createRestartSession } from '../desktop/electron-fixtures/orca-restart'
import { dateField, dayAt, openedPages, signInToGoogle } from './kin-google-sign-in'

const tasksOf = (page: Page): Locator =>
  page.locator('.kin-today').getByLabel('Tasks', { exact: true })
/** By its own title: the row of a part names its whole task too. */
const rowOf = (page: Page, title: string): Locator =>
  tasksOf(page)
    .locator('.kin-task')
    .filter({ has: page.locator('.kin-task-title', { hasText: title }) })
const due = (daysAhead: number) => ({ due: dateField(dayAt(daysAhead)) })

test('Tasks: tick, add, change and delete', async () => {
  const google = await new KinGoogleStandIn().start()
  const long = 'Call the printer about the paper, the size and the price of the new menu cards'
  google.putTask('My Tasks', long, { id: 'printer', ...due(0), notes: 'Ask for Ana.' })
  google.putTask('My Tasks', 'Plan the site', { id: 'plan', ...due(3) })
  google.putTask('My Tasks', 'Write the texts', { id: 'texts', parent: 'plan' })
  google.putTask('My Tasks', 'Choose the photos', { id: 'photos', parent: 'plan', ...due(1) })
  google.putTask('Clients', 'Send the offer', { id: 'offer', ...due(-1) })
  google.putTask('Clients', 'Read the notes', {
    id: 'notes',
    assignmentInfo: { surfaceType: 'DOCUMENT' }
  })
  google.putTask('Clients', 'Old work', {
    status: 'completed',
    completed: new Date(dayAt(-2)).toISOString()
  })
  const session = createRestartSession(test.info(), { KIN_GOOGLE_STAND_IN: google.url })
  const { app, page } = await session.launch()
  try {
    const tasks = tasksOf(page)
    await signInToGoogle(app, page, session.userDataDir)
    await expect(tasks.locator('.kin-task')).toHaveCount(6)
    await expect(tasks.locator('.kin-rem-sub')).toHaveText([
      'Late',
      'Today',
      'Tomorrow',
      /./,
      'No date'
    ])
    await expect(rowOf(page, 'Send the offer')).toContainText('Yesterday · Clients')
    await expect(rowOf(page, 'Choose the photos')).toContainText('Part of Plan the site')

    // A tick shows at once, and a wrong one can go back.
    const printer = rowOf(page, long)
    await printer.getByRole('button', { name: `Mark ${long} done` }).click()
    await expect(printer).toHaveClass(/is-done/)
    await expect.poll(() => google.lists.get('My Tasks')?.get('printer')?.status).toBe('completed')
    await printer.getByRole('button', { name: `Mark ${long} not done` }).click()
    await expect(printer).not.toHaveClass(/is-done/)
    await expect
      .poll(() => google.lists.get('My Tasks')?.get('printer')?.status)
      .toBe('needsAction')

    // Google does not take it: the tick goes back, and Kin says why.
    google.before = (call) =>
      call.method === 'PATCH' ? refuse(500, 'backendError', 'Google has a problem.') : undefined
    const offer = rowOf(page, 'Send the offer')
    await offer.getByRole('button', { name: 'Mark Send the offer done' }).click()
    await expect(tasks.getByRole('alert')).toHaveText('Send the offer: Google has a problem.')
    await expect(offer).not.toHaveClass(/is-done/)
    google.before = null

    await tasks.getByRole('button', { name: 'Add a task' }).click()
    const add = tasks.getByRole('form', { name: 'New task' })
    await expect(add.getByRole('button', { name: 'Add' })).toBeDisabled()
    await add.getByLabel('Title').fill('Book the room')
    await add.getByRole('button', { name: 'Tomorrow' }).click()
    await expect(add.getByLabel('Date')).toHaveValue(dateField(dayAt(1)))
    await add.getByLabel('List').selectOption('Clients')
    await add.getByRole('button', { name: 'Add' }).click()
    await expect(add).toBeHidden()
    await tasks.getByRole('button', { name: 'Show all 7' }).click()
    const room = rowOf(page, 'Book the room')
    await expect(room).toContainText('Clients')

    await room.getByRole('button', { name: /^Book the room/ }).click()
    const change = tasks.getByRole('form', { name: 'Change Book the room' })
    await change.getByLabel('Title').fill('Book the big room')
    await change.getByLabel('Notes').fill('For ten people')
    await change.getByRole('button', { name: 'No date' }).click()
    await change.getByRole('button', { name: 'Save' }).click()
    await expect(change).toBeHidden()
    await expect(rowOf(page, 'Book the big room').getByLabel('Has notes')).toBeVisible()
    const saved = [...(google.lists.get('Clients')?.values() ?? [])].find((task) =>
      task.title.startsWith('Book')
    )
    expect(saved).toMatchObject({ title: 'Book the big room', notes: 'For ten people' })
    expect(saved).not.toHaveProperty('due')

    // Kin asks before it deletes, and the parts go too.
    await rowOf(page, 'Plan the site')
      .getByRole('button', { name: /^Plan the site/ })
      .click()
    await tasks.getByRole('button', { name: 'Delete' }).click()
    const question = tasks.getByRole('alertdialog', { name: 'Delete Plan the site?' })
    await expect(question).toContainText('Its 2 subtasks go too.')
    await question.getByRole('button', { name: 'Delete' }).click()
    await expect(question).toBeHidden()
    await expect(rowOf(page, 'Write the texts')).toHaveCount(0)
    expect([...(google.lists.get('My Tasks')?.keys() ?? [])]).toEqual(['printer'])

    // The original of this one is in a document.
    await rowOf(page, 'Read the notes')
      .getByRole('button', { name: /^Read the notes/ })
      .click()
    const notes = tasks.getByRole('form', { name: 'Change Read the notes' })
    await expect(notes).toContainText('Delete it there.')
    await expect(notes.getByRole('button', { name: 'Delete' })).toHaveCount(0)
    await notes.getByRole('button', { name: 'Cancel' }).click()
  } finally {
    await session.dispose(app)
    await google.stop()
  }
})

test('Tasks: the Tasks API is off in the Google project', async () => {
  const google = await new KinGoogleStandIn().start()
  google.putTask('My Tasks', 'Call the printer')
  google.before = (call) =>
    call.path.startsWith('/tasks')
      ? refuse(403, 'accessNotConfigured', 'Google Tasks API has not been used in project 123456.')
      : undefined
  const session = createRestartSession(test.info(), { KIN_GOOGLE_STAND_IN: google.url })
  const { app, page } = await session.launch()
  try {
    const tasks = tasksOf(page)
    await signInToGoogle(app, page, session.userDataDir)
    await expect(tasks.getByText('Google Tasks is off in your Google project.')).toBeVisible()
    await tasks.getByRole('button', { name: 'Turn it on in Google' }).click()
    await expect
      .poll(() => openedPages(app))
      .toContain(
        'https://console.cloud.google.com/apis/library/tasks.googleapis.com?project=123456'
      )
    google.before = null
    await tasks.getByRole('button', { name: 'Try again' }).click()
    await expect(rowOf(page, 'Call the printer')).toBeVisible()
    await expect(tasks.locator('.kin-rem-sub')).toHaveCount(0)
  } finally {
    await session.dispose(app)
    await google.stop()
  }
})
