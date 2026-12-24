import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { WebContents } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KinTask, KinTasksState } from '../../../shared/kin/kin-task-types'
import {
  KinGoogleStandIn,
  READ_ONLY,
  refuse
} from '../google/testing/kin-google-stand-in.test-fixture'

const { folder, open, send } = vi.hoisted(() => ({
  folder: { path: '' },
  open: vi.fn(async () => {}),
  send: vi.fn()
}))

vi.mock('electron', () => ({
  app: { getPath: () => folder.path, isPackaged: false, once: () => {} },
  shell: { openExternal: open },
  powerMonitor: { on: () => {} },
  webContents: { fromId: () => ({ isDestroyed: () => false, send }) },
  // The test keeps the file readable. Windows encrypts it in the app.
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (text: string) => Buffer.from(text),
    decryptString: (raw: Buffer) => raw.toString()
  }
}))
vi.mock('../../ipc/ui', () => ({ getTrustedUIRendererWindow: () => null }))
vi.mock('../google/kin-google-app-file', () => ({ pickGoogleAppFile: async () => null }))

const TASKS =
  'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/tasks'
const DAY = 24 * 60 * 60_000
const PATCH = ['PATCH', /^\/tasks\/v1\//] as const

let google: KinGoogleStandIn

async function start(scope = TASKS) {
  const file = path.join(folder.path, 'kin', 'google-calendar.bin')
  mkdirSync(path.dirname(file), { recursive: true })
  const app = { clientId: '123456-kin.apps.googleusercontent.com', clientSecret: 'TEST-ONLY' }
  const refreshToken = google.signIn(scope)
  writeFileSync(file, JSON.stringify({ version: 1, app, refreshToken, email: null, scope }))
  vi.resetModules()
  const session = await import('../google/kin-google-session')
  const service = await import('./kin-tasks-service')
  session.startKinGoogleSession()
  service.startKinTasks()
  const page = { id: 1, once: () => {} } as unknown as WebContents
  const state = (): KinTasksState => service.getKinTasks(page)
  state()
  await service.refreshKinTasks()
  const on = () => {
    const now = state()
    if (now.status !== 'on') {
      throw new Error('The tasks are off.')
    }
    return now
  }
  const task = (title: string): KinTask => {
    const found = on().tasks.find((each) => each.title === title)
    if (!found) {
      throw new Error(`No task ${title}.`)
    }
    return found
  }
  return { service, state, on, task }
}
const titles = (tasks: readonly KinTask[]): string[] => tasks.map((each) => each.title)
const inGoogle = (list: string) => [...(google.lists.get(list)?.values() ?? [])]

beforeEach(async () => {
  folder.path = mkdtempSync(path.join(os.tmpdir(), 'kin-tasks-'))
  google = await new KinGoogleStandIn().start()
  process.env.KIN_GOOGLE_STAND_IN = google.url
  send.mockClear()
  open.mockClear()
})
afterEach(async () => {
  delete process.env.KIN_GOOGLE_STAND_IN
  await google.stop()
  rmSync(folder.path, { recursive: true, force: true })
})

describe('the tasks from Google', () => {
  it('are the open ones and those done today, each part under its task', async () => {
    const done = (ago: number) => ({
      status: 'completed' as const,
      hidden: true,
      completed: new Date(Date.now() - ago).toISOString()
    })
    google.putTask('My Tasks', 'Plan the site', { id: 'plan', notes: 'Six pages' })
    google.putTask('My Tasks', 'Call the printer', { due: '2026-12-24T00:00:00.000Z' })
    google.putTask('My Tasks', 'Write the texts', { parent: 'plan' })
    google.putTask('My Tasks', 'Send the offer', done(0))
    google.putTask('My Tasks', 'Old work', done(2 * DAY))
    google.putTask('Clients', 'Read the notes', { assignmentInfo: { surfaceType: 'DOCUMENT' } })
    const { on, task } = await start()
    expect(on().lists).toEqual([
      { id: 'My Tasks', title: 'My Tasks' },
      { id: 'Clients', title: 'Clients' }
    ])
    expect(titles(on().tasks)).toEqual([
      'Plan the site',
      'Write the texts',
      'Call the printer',
      'Send the offer',
      'Read the notes'
    ])
    expect(task('Plan the site')).toMatchObject({ notes: 'Six pages', due: null, doneAt: null })
    expect(task('Write the texts').parentId).toBe('plan')
    expect(task('Call the printer').due).toBe('2026-12-24')
    expect(task('Send the offer').doneAt).toBeGreaterThan(Date.now() - DAY)
    expect(task('Read the notes')).toMatchObject({ assigned: true, listId: 'Clients' })
    expect(on()).toMatchObject({ error: null, apiOff: false })
  })

  it('come from all pages', async () => {
    for (let n = 1; n <= 230; n += 1) {
      google.putTask('My Tasks', `Task ${n}`)
    }
    const { on } = await start()
    expect(on().tasks).toHaveLength(230)
  })

  it('are off when the sign-in does not permit them', async () => {
    google.putTask('My Tasks', 'Call the printer')
    const { state, service } = await start(READ_ONLY)
    expect(state()).toEqual({ status: 'off' })
    expect(google.callsTo('GET', /^\/tasks/)).toEqual([])
    expect(await service.changeKinTask({ type: 'done', id: 'task1', done: true })).toMatchObject({
      ok: false
    })
  })

  it('stay in the list without a connection', async () => {
    google.putTask('My Tasks', 'Call the printer')
    const { on, service } = await start()
    await google.stop()
    await service.refreshKinTasks()
    expect(on()).toMatchObject({ error: 'No connection to Google.', apiOff: false })
    expect(titles(on().tasks)).toEqual(['Call the printer'])
    await google.start()
  })

  it('say where to turn the API on', async () => {
    google.before = (call) =>
      call.path.startsWith('/tasks')
        ? refuse(
            403,
            'accessNotConfigured',
            'Google Tasks API has not been used in project 123456 before or it is disabled.'
          )
        : undefined
    const { on, service } = await start()
    expect(on()).toMatchObject({ apiOff: true, lastSyncAt: null })
    service.openKinTasksApiPage()
    expect(open).toHaveBeenCalledWith(
      'https://console.cloud.google.com/apis/library/tasks.googleapis.com?project=123456'
    )
  })
})

describe('a tick', () => {
  it('shows at once, and does the open parts first', async () => {
    google.putTask('My Tasks', 'Plan the site', { id: 'plan' })
    google.putTask('My Tasks', 'Write the texts', { id: 'texts', parent: 'plan' })
    const { service, on, task } = await start()
    const answer = service.changeKinTask({ type: 'done', id: 'plan', done: true })
    expect(on().tasks.every((each) => each.doneAt !== null)).toBe(true)
    // A refresh during the tick must not bring the old state back.
    await service.refreshKinTasks()
    expect(task('Plan the site').doneAt).not.toBeNull()
    expect(await answer).toEqual({ ok: true })
    expect(google.callsTo(...PATCH).map((call) => call.path.split('/').at(-1))).toEqual([
      'texts',
      'plan'
    ])
    await vi.waitFor(() => expect(on().lastSyncAt).not.toBeNull())
    expect(inGoogle('My Tasks').map((each) => each.status)).toEqual(['completed', 'completed'])

    expect(await service.changeKinTask({ type: 'done', id: 'plan', done: false })).toEqual({
      ok: true
    })
    await service.refreshKinTasks()
    expect(task('Plan the site').doneAt).toBeNull()
    expect(task('Write the texts').doneAt).not.toBeNull()
    expect(google.lists.get('My Tasks')?.get('plan')).not.toHaveProperty('completed')
  })

  it('goes back when Google does not take it', async () => {
    google.putTask('My Tasks', 'Plan the site', { id: 'plan' })
    google.putTask('My Tasks', 'Write the texts', { id: 'texts', parent: 'plan' })
    const { service, task } = await start()
    google.before = (call) =>
      call.method === 'PATCH' && call.path.endsWith('/plan')
        ? refuse(500, 'backendError', 'Google has a problem.')
        : undefined
    expect(await service.changeKinTask({ type: 'done', id: 'plan', done: true })).toEqual({
      ok: false,
      message: 'Google has a problem.'
    })
    expect(task('Plan the site').doneAt).toBeNull()
    expect(task('Write the texts').doneAt).not.toBeNull()
  })
})

describe('a change', () => {
  it('sends only what the user changed', async () => {
    google.putTask('My Tasks', 'Call the printer', { id: 'call', notes: 'Ask for Ana' })
    const { service, task } = await start()
    // Somebody writes on the phone at the same time.
    google.putTask('My Tasks', 'Call the printer', { id: 'call', notes: 'Ask for Ben' })
    const change = { type: 'change', id: 'call', input: { due: '2026-12-31' } }
    expect(await service.changeKinTask(change)).toEqual({ ok: true })
    expect(google.callsTo(...PATCH)[0].body).toEqual({ due: '2026-12-31T00:00:00.000Z' })
    expect(task('Call the printer')).toMatchObject({ due: '2026-12-31', notes: 'Ask for Ben' })

    await service.changeKinTask({
      ...change,
      input: { due: null, title: ' Write to the printer ' }
    })
    expect(task('Write to the printer').due).toBeNull()
    expect(inGoogle('My Tasks')[0]).not.toHaveProperty('due')
  })

  it('says it when the task is gone', async () => {
    google.putTask('My Tasks', 'Call the printer', { id: 'call' })
    const { service, on } = await start()
    google.lists.get('My Tasks')?.delete('call')
    const change = { type: 'change', id: 'call', input: { title: 'Call Ana' } }
    expect(await service.changeKinTask(change)).toEqual({
      ok: false,
      message: 'It is no longer in Google.'
    })
    await service.refreshKinTasks()
    expect(on().tasks).toEqual([])
  })

  it.each([
    [{ type: 'add', listId: 'My Tasks', input: { title: ' ', notes: '', due: null } }],
    [{ type: 'add', listId: 'My Tasks', input: { title: 'A', notes: '', due: '24.12.2026' } }],
    [{ type: 'change', id: 'call', input: { title: '' } }],
    [{ type: 'clear' }]
  ])('needs a complete task: %j', async (change) => {
    google.putTask('My Tasks', 'Call the printer', { id: 'call' })
    const { service } = await start()
    expect(await service.changeKinTask(change)).toEqual({
      ok: false,
      message: 'This task is not complete.'
    })
    expect(google.calls.every((call) => call.method === 'GET' || call.path === '/token')).toBe(true)
  })
})

describe('add and delete', () => {
  it('puts a new task at the top of its list before the answer', async () => {
    google.putTask('My Tasks', 'Call the printer')
    google.putTask('Clients', 'Send the offer')
    const { service, on } = await start()
    const input = { title: 'Book the room', notes: 'For ten people', due: '2026-12-28' }
    expect(await service.changeKinTask({ type: 'add', listId: 'Clients', input })).toEqual({
      ok: true
    })
    expect(titles(on().tasks)).toEqual(['Call the printer', 'Book the room', 'Send the offer'])
    expect(on().tasks[1]).toMatchObject({ ...input, listId: 'Clients' })
  })

  it('deletes a task with its parts, also when one is gone already', async () => {
    google.putTask('My Tasks', 'Plan the site', { id: 'plan' })
    google.putTask('My Tasks', 'Write the texts', { id: 'texts', parent: 'plan' })
    google.putTask('My Tasks', 'Choose the photos', { id: 'photos', parent: 'plan' })
    google.putTask('My Tasks', 'Call the printer')
    const { service, on } = await start()
    google.lists.get('My Tasks')?.delete('texts')
    expect(await service.changeKinTask({ type: 'delete', id: 'plan' })).toEqual({ ok: true })
    expect(inGoogle('My Tasks').map((each) => each.title)).toEqual(['Call the printer'])
    expect(titles(on().tasks)).toEqual(['Call the printer'])
  })

  it('does not delete a task of a document', async () => {
    google.putTask('My Tasks', 'Read the notes', {
      id: 'notes',
      assignmentInfo: { surfaceType: 'DOCUMENT' }
    })
    const { service } = await start()
    expect(await service.changeKinTask({ type: 'delete', id: 'notes' })).toMatchObject({
      ok: false
    })
    expect(google.callsTo('DELETE', /./)).toEqual([])
  })
})
