// Kin calendar: reads the primary Google Calendar every few minutes and shows a Windows
// notification 10 minutes before each meeting. Clicking it opens the meeting link.
import { app, powerMonitor, webContents } from 'electron'
import {
  KIN_CALENDAR_CHANNELS,
  type KinCalendarAction,
  type KinCalendarState,
  type KinMeeting
} from '../../../shared/kin/kin-calendar-types'
import { getTrustedUIRendererWindow } from '../../ipc/ui'
import {
  KinSignInEnded,
  refreshGoogleAccess,
  revokeGoogleSignIn,
  signInToGoogle,
  type KinAccessToken
} from './kin-calendar-auth'
import {
  describeMeetingAlert,
  dueMeetingAlerts,
  nextMeetingAlertAt,
  recentAlertKeys,
  toMeetings
} from './kin-calendar-schedule'
import { pickGoogleAppFile } from './kin-calendar-app-file'
import { fetchPrimaryEvents } from './kin-calendar-google'
import { notifyMeeting, openMeeting } from './kin-calendar-notify'
import {
  canEncrypt,
  deleteCalendarSecrets,
  loadCalendarSecrets,
  loadFiredAlerts,
  saveCalendarSecrets,
  saveFiredAlerts,
  type KinCalendarSecrets
} from './kin-calendar-store'

const POLL_MS = 5 * 60 * 1000
const MAX_TIMER_MS = 60 * 1000

let secrets: KinCalendarSecrets | null = null
let access: KinAccessToken | null = null
let meetings: KinMeeting[] = []
let lastSyncAt: number | null = null
let syncError: string | null = null
let connectError: string | null = null
let endedReason: string | null = null
let signIn: AbortController | null = null
let syncing: Promise<void> | null = null
let fired = new Set<string>()
let alertTimer: NodeJS.Timeout | null = null
let pollTimer: NodeJS.Timeout | null = null
let started = false
const subscribers = new Set<number>()

function currentState(): KinCalendarState {
  if (!canEncrypt()) {
    return { status: 'unsupported' }
  }
  if (signIn) {
    return { status: 'signing-in' }
  }
  if (secrets && endedReason) {
    return { status: 'reconnect', email: secrets.email, reason: endedReason }
  }
  if (secrets?.refreshToken) {
    return { status: 'connected', email: secrets.email, meetings, lastSyncAt, error: syncError }
  }
  return { status: 'disconnected', hasApp: secrets !== null, error: connectError }
}

function broadcast(): void {
  const state = currentState()
  for (const id of subscribers) {
    const target = webContents.fromId(id)
    if (!target || target.isDestroyed()) {
      subscribers.delete(id)
      continue
    }
    target.send(KIN_CALENDAR_CHANNELS.update, state)
  }
}

function alertTick(): void {
  alertTimer = null
  const now = Date.now()
  const alerts = dueMeetingAlerts(meetings, fired, now)
  if (alerts.length > 0) {
    for (const alert of alerts) {
      const text = describeMeetingAlert(alert, now)
      notifyMeeting(alert.meeting, text, (key) => meetings.find((m) => m.key === key))
      fired.add(alert.meeting.key)
    }
    fired = recentAlertKeys(fired, now)
    saveFiredAlerts([...fired])
  }
  scheduleAlerts()
}

function scheduleAlerts(): void {
  if (alertTimer) {
    clearTimeout(alertTimer)
    alertTimer = null
  }
  if (!started || !secrets?.refreshToken || endedReason) {
    return
  }
  const next = nextMeetingAlertAt(meetings, fired, Date.now())
  if (next === null) {
    return
  }
  alertTimer = setTimeout(alertTick, Math.max(0, Math.min(next - Date.now(), MAX_TIMER_MS)))
}

function persistSecrets(): void {
  if (secrets) {
    saveCalendarSecrets(secrets)
  }
}

async function accessToken(renew: boolean): Promise<string> {
  if (!secrets?.refreshToken) {
    throw new Error('Not connected.')
  }
  if (!renew && access && access.expiresAt > Date.now()) {
    return access.token
  }
  access = await refreshGoogleAccess(secrets.app, secrets.refreshToken)
  return access.token
}

async function syncNow(): Promise<void> {
  if (syncing) {
    return syncing
  }
  if (!secrets?.refreshToken || endedReason) {
    return
  }
  syncing = (async () => {
    try {
      const now = Date.now()
      const answer = await fetchPrimaryEvents(accessToken, now)
      meetings = toMeetings(answer.items)
      lastSyncAt = now
      syncError = null
      if (answer.email && secrets && secrets.email !== answer.email) {
        secrets = { ...secrets, email: answer.email }
        persistSecrets()
      }
    } catch (error) {
      if (error instanceof KinSignInEnded) {
        endedReason = error.message
        access = null
      } else {
        syncError = (error as Error).message
      }
    } finally {
      syncing = null
      broadcast()
      scheduleAlerts()
    }
  })()
  return syncing
}

function startPolling(): void {
  if (pollTimer) {
    clearInterval(pollTimer)
  }
  pollTimer = setInterval(() => void syncNow(), POLL_MS)
}

async function connect(): Promise<void> {
  if (!secrets || signIn) {
    return
  }
  const controller = new AbortController()
  signIn = controller
  connectError = null
  broadcast()
  try {
    const result = await signInToGoogle(secrets.app, controller.signal)
    secrets = { ...secrets, refreshToken: result.refreshToken }
    access = result.access
    endedReason = null
    syncError = null
    persistSecrets()
    signIn = null
    getTrustedUIRendererWindow()?.focus()
    broadcast()
    await syncNow()
  } catch (error) {
    if (!controller.signal.aborted) {
      connectError = (error as Error).message
      if (endedReason && secrets) {
        endedReason = (error as Error).message
      }
    }
  } finally {
    if (signIn === controller) {
      signIn = null
    }
    broadcast()
  }
}

async function chooseApp(): Promise<void> {
  const picked = await pickGoogleAppFile()
  if (!picked || !picked.ok) {
    connectError = picked?.message ?? connectError
    broadcast()
    return
  }
  const sameApp = secrets?.app.clientId === picked.app.clientId
  secrets = {
    version: 1,
    app: picked.app,
    refreshToken: sameApp ? (secrets?.refreshToken ?? null) : null,
    email: sameApp ? (secrets?.email ?? null) : null
  }
  access = null
  endedReason = null
  connectError = null
  persistSecrets()
  broadcast()
  await connect()
}

async function disconnect(): Promise<void> {
  signIn?.abort()
  const token = secrets?.refreshToken
  secrets = null
  access = null
  meetings = []
  lastSyncAt = null
  syncError = null
  endedReason = null
  connectError = null
  deleteCalendarSecrets()
  scheduleAlerts()
  broadcast()
  if (token) {
    await revokeGoogleSignIn(token)
  }
}

export async function runKinCalendarAction(action: KinCalendarAction): Promise<KinCalendarState> {
  if (!canEncrypt()) {
    return currentState()
  }
  try {
    switch (action) {
      case 'choose-app':
        await chooseApp()
        break
      case 'connect':
        void connect()
        break
      case 'cancel':
        signIn?.abort()
        break
      case 'disconnect':
        await disconnect()
        break
      case 'refresh':
        await syncNow()
        break
    }
  } catch (error) {
    connectError = (error as Error).message
    broadcast()
  }
  return currentState()
}

export function getKinCalendarState(sender: Electron.WebContents): KinCalendarState {
  if (!subscribers.has(sender.id)) {
    subscribers.add(sender.id)
    sender.once('destroyed', () => subscribers.delete(sender.id))
  }
  return currentState()
}

/** The renderer asks by key; only a link Google gave for a known meeting is opened. */
/** A click on a meeting alert in Kin Notch: same as a click on its toast. */
export function openKinMeeting(key: string): void {
  openMeeting(meetings.find((m) => m.key === key))
}

export function joinKinMeeting(key: string): void {
  const meeting = meetings.find((m) => m.key === key)
  if (meeting?.joinUrl) {
    openMeeting(meeting)
  }
}

/** Call once when the app is ready. */
export function startKinCalendar(): void {
  if (started) {
    return
  }
  started = true
  secrets = loadCalendarSecrets()
  fired = new Set(loadFiredAlerts())
  startPolling()
  // Let the window appear first, then read the calendar.
  setTimeout(() => void syncNow(), 3000)
  const wake = (): void => void syncNow()
  powerMonitor.on('resume', wake)
  powerMonitor.on('unlock-screen', wake)
  app.once('will-quit', () => {
    started = false
    signIn?.abort()
    if (alertTimer) {
      clearTimeout(alertTimer)
      alertTimer = null
    }
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  })
}
