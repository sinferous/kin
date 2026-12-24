import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { WebContents } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KinCalendarState } from '../../../shared/kin/kin-calendar-types'
import { KinGoogleStandIn, READ_ONLY } from './testing/kin-google-stand-in.test-fixture'

const { folder, browser, send } = vi.hoisted(() => ({
  folder: { path: '' },
  browser: { open: (_url: string): Promise<unknown> => Promise.resolve() },
  send: vi.fn()
}))

vi.mock('electron', () => ({
  app: { getPath: () => folder.path, isPackaged: false, once: () => {} },
  shell: { openExternal: (url: string) => browser.open(url) },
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
vi.mock('../calendar/kin-calendar-notify', () => ({
  notifyMeeting: () => {},
  openMeeting: () => {}
}))
vi.mock('./kin-google-app-file', () => ({
  pickGoogleAppFile: async () => ({ ok: true, app: APP })
}))

const APP = { clientId: 'kin-test.apps.googleusercontent.com', clientSecret: 'TEST-ONLY' }
const EVENTS = 'https://www.googleapis.com/auth/calendar.events'
const TASKS = 'https://www.googleapis.com/auth/tasks'

let google: KinGoogleStandIn
const file = (): string => path.join(folder.path, 'kin', 'google-calendar.bin')
const saved = () => JSON.parse(readFileSync(file(), 'utf8'))

/** The file as Kin left it before it could change events: without `scope`. */
function signedInBefore(): void {
  mkdirSync(path.dirname(file()), { recursive: true })
  const refreshToken = google.signIn(READ_ONLY)
  writeFileSync(file(), JSON.stringify({ version: 1, app: APP, refreshToken, email: null }))
}

async function start() {
  vi.resetModules()
  const session = await import('./kin-google-session')
  const calendar = await import('../calendar/kin-calendar-service')
  session.startKinGoogleSession()
  calendar.startKinCalendar()
  const page = { id: 1, once: () => {} } as unknown as WebContents
  const state = (): KinCalendarState => calendar.getKinCalendarState(page)
  state()
  return { session, calendar, state }
}
const connected = (state: KinCalendarState) => {
  if (state.status !== 'connected') {
    throw new Error(`The calendar is ${state.status}.`)
  }
  return state
}

beforeEach(async () => {
  folder.path = mkdtempSync(path.join(os.tmpdir(), 'kin-google-'))
  google = await new KinGoogleStandIn().start()
  process.env.KIN_GOOGLE_STAND_IN = google.url
  // The browser goes to Google's page, and Google sends it back to Kin.
  browser.open = (url) => fetch(url)
  google.put('standup', Date.now() + 60 * 60_000, { summary: 'Stand-up' })
  send.mockClear()
})
afterEach(async () => {
  delete process.env.KIN_GOOGLE_STAND_IN
  await google.stop()
  rmSync(folder.path, { recursive: true, force: true })
})

describe('the Google sign-in', () => {
  it('asks for events and tasks, and reads the calendar', async () => {
    const { calendar, state } = await start()
    expect(state()).toEqual({ status: 'disconnected', hasApp: false, error: null })
    await calendar.runKinCalendarAction('choose-app')
    await vi.waitFor(() => expect(connected(state()).meetings).toHaveLength(1))
    expect(google.callsTo('GET', /^\/auth$/)[0].query.get('scope')).toBe(`${EVENTS} ${TASKS}`)
    expect(connected(state())).toMatchObject({
      email: 'me@example.com',
      access: { events: true, tasks: true },
      signingIn: false,
      signInError: null,
      error: null
    })
    expect(saved()).toMatchObject({ scope: `${EVENTS} ${TASKS}`, email: 'me@example.com' })
  })

  it('keeps the calendar readable with the sign-in from before', async () => {
    signedInBefore()
    const { calendar, state } = await start()
    await calendar.runKinCalendarAction('refresh')
    expect(connected(state()).meetings.map((m) => m.title)).toEqual(['Stand-up'])
    expect(connected(state()).access).toEqual({ events: false, tasks: false })
    expect(saved().scope).toBe(READ_ONLY)
  })

  it('shows the calendar while the user allows more, and after it', async () => {
    signedInBefore()
    const { calendar, state } = await start()
    await calendar.runKinCalendarAction('refresh')
    let allow = (): void => {}
    browser.open = (url) => new Promise((resolve) => (allow = () => resolve(fetch(url))))
    await calendar.runKinCalendarAction('connect')
    expect(connected(state())).toMatchObject({ signingIn: true, access: { events: false } })
    expect(connected(state()).meetings).toHaveLength(1)
    await calendar.runKinCalendarAction('refresh')
    expect(connected(state()).error).toBeNull()
    allow()
    await vi.waitFor(() => expect(connected(state()).signingIn).toBe(false))
    expect(connected(state()).access).toEqual({ events: true, tasks: true })
    expect(connected(state()).meetings).toHaveLength(1)
  })

  it.each([
    ['says no', null, 'Access was not allowed in the browser.'],
    ['leaves out the calendar', TASKS, /Calendar access was not ticked/]
  ])('keeps the old sign-in when the user %s', async (_what, allows, line) => {
    signedInBefore()
    const before = saved().refreshToken
    const { calendar, state } = await start()
    google.allows = allows
    await calendar.runKinCalendarAction('connect')
    await vi.waitFor(() => expect(connected(state()).signInError).toMatch(line))
    expect(saved().refreshToken).toBe(before)
    await calendar.runKinCalendarAction('refresh')
    expect(connected(state()).meetings).toHaveLength(1)
    await calendar.runKinCalendarAction('cancel')
    expect(connected(state()).signInError).toBeNull()
  })

  it('works without the tasks', async () => {
    const { calendar, state } = await start()
    google.allows = EVENTS
    await calendar.runKinCalendarAction('choose-app')
    await vi.waitFor(() =>
      expect(connected(state()).access).toEqual({ events: true, tasks: false })
    )
  })

  it('stops the sign-in when the user cancels', async () => {
    const { calendar, state } = await start()
    browser.open = () => Promise.resolve()
    await calendar.runKinCalendarAction('choose-app')
    expect(state()).toEqual({ status: 'signing-in' })
    await calendar.runKinCalendarAction('cancel')
    await vi.waitFor(() =>
      expect(state()).toEqual({ status: 'disconnected', hasApp: true, error: null })
    )
  })

  it('asks for a new sign-in when Google ended the old one', async () => {
    signedInBefore()
    const { calendar, state } = await start()
    google.endSignIns()
    await calendar.runKinCalendarAction('refresh')
    expect(state()).toEqual({
      status: 'reconnect',
      email: null,
      reason: 'Google ended the sign-in. Connect again.'
    })
    await calendar.runKinCalendarAction('connect')
    await vi.waitFor(() => expect(connected(state()).meetings).toHaveLength(1))
  })

  it('renews an access token one time for two requests', async () => {
    signedInBefore()
    const { session, calendar, state } = await start()
    const [one, two] = await Promise.all([
      session.kinGoogleToken(false),
      session.kinGoogleToken(false)
    ])
    expect(one).toBe(two)
    expect(google.callsTo('POST', /^\/token$/)).toHaveLength(1)
    google.endPasses()
    await calendar.runKinCalendarAction('refresh')
    expect(connected(state()).error).toBeNull()
    expect(google.callsTo('POST', /^\/token$/)).toHaveLength(2)
  })

  it('deletes the sign-in here and at Google', async () => {
    signedInBefore()
    const { calendar, state } = await start()
    await calendar.runKinCalendarAction('refresh')
    const { refreshToken } = saved()
    await calendar.runKinCalendarAction('disconnect')
    expect(existsSync(file())).toBe(false)
    expect(state()).toEqual({ status: 'disconnected', hasApp: false, error: null })
    expect(google.callsTo('POST', /^\/revoke$/)[0].body.token).toBe(refreshToken)
  })

  it('says it when there is no connection, and keeps the list', async () => {
    signedInBefore()
    const { calendar, state } = await start()
    await calendar.runKinCalendarAction('refresh')
    await google.stop()
    await calendar.runKinCalendarAction('refresh')
    expect(connected(state())).toMatchObject({ error: 'No connection to Google.' })
    expect(connected(state()).meetings).toHaveLength(1)
    await google.start()
  })
})

describe('a change of an event', () => {
  it('is in the list before the answer', async () => {
    const { calendar, state } = await start()
    await calendar.runKinCalendarAction('choose-app')
    await vi.waitFor(() => expect(connected(state()).meetings).toHaveLength(1))
    const titles = (): string[] => connected(state()).meetings.map((m) => m.title)
    const [seen] = connected(state()).meetings
    const change = {
      type: 'change',
      id: seen.id,
      version: seen.version,
      emailGuests: false,
      input: { ...seen, title: 'Daily', location: '' }
    }
    // A refresh from before the change must not win.
    void calendar.runKinCalendarAction('refresh')
    expect(await calendar.changeKinEvent(change)).toEqual({ ok: true })
    expect(titles()).toEqual(['Daily'])

    google.put('standup', seen.startMs, { summary: 'Moved by Ana' })
    const again = { ...change, input: { ...change.input, title: 'Weekly' } }
    expect(await calendar.changeKinEvent(again)).toMatchObject({ ok: false, reason: 'changed' })
    expect(titles()).toEqual(['Moved by Ana'])
  })
})

describe('the addresses', () => {
  it('are of Google, except for a stand-in on this PC', async () => {
    const { kinGoogleUrl, setKinGoogleStandIn } = await import('./kin-google-api')
    const host = (): string => kinGoogleUrl('calendar', 'calendars', 'a/../b').href
    setKinGoogleStandIn('https://evil.example')
    expect(host()).toBe('https://www.googleapis.com/calendar/v3/calendars/a%2F..%2Fb')
    setKinGoogleStandIn('http://127.0.0.1:80.evil.example')
    expect(host()).toContain('https://www.googleapis.com/')
    setKinGoogleStandIn('http://127.0.0.1:4000')
    expect(host()).toBe('http://127.0.0.1:4000/calendar/v3/calendars/a%2F..%2Fb')
    setKinGoogleStandIn(undefined)
    expect(host()).toContain('https://www.googleapis.com/')
    expect(kinGoogleUrl('tasks', 'users', '@me', 'lists').href).toBe(
      'https://tasks.googleapis.com/tasks/v1/users/@me/lists'
    )
  })
})
