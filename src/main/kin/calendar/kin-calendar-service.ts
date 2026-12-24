// Kin calendar: reads the primary Google Calendar every few minutes and shows a Windows
// notification 10 minutes before each meeting. Clicking it opens the meeting link.
import { app, powerMonitor, webContents } from 'electron'
import {
  KIN_CALENDAR_CHANNELS,
  type KinCalendarAction,
  type KinCalendarState,
  type KinEventResult,
  type KinMeeting
} from '../../../shared/kin/kin-calendar-types'
import {
  keepKinGoogleEmail,
  kinGoogleSession,
  kinGoogleToken,
  onKinGoogle,
  runKinGoogleAction,
  type KinGoogleEvent
} from '../google/kin-google-session'
import { readKinJson, writeKinJson } from '../kin-json-file'
import {
  describeMeetingAlert,
  dueMeetingAlerts,
  nextMeetingAlertAt,
  recentAlertKeys,
  toMeetings
} from './kin-calendar-schedule'
import { runKinEventChange } from './kin-calendar-changes'
import { fetchPrimaryEvents } from './kin-calendar-google'
import { notifyMeeting, openEventPage, openMeeting } from './kin-calendar-notify'

const POLL_MS = 5 * 60 * 1000
const MAX_TIMER_MS = 60 * 1000
const FIRED_FILE = 'calendar-alerts.json'

let meetings: KinMeeting[] = []
let lastSyncAt: number | null = null
let syncError: string | null = null
let syncing: Promise<void> | null = null
/** Counts the sign-ins, so an answer for the one before is dropped. */
let account = 0
let fired = new Set<string>()
let alertTimer: NodeJS.Timeout | null = null
let pollTimer: NodeJS.Timeout | null = null
let started = false
const subscribers = new Set<number>()

function currentState(): KinCalendarState {
  const session = kinGoogleSession()
  return session.status === 'connected'
    ? { ...session, meetings, lastSyncAt, error: syncError }
    : session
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

function loadFired(): Set<string> {
  const saved = readKinJson(FIRED_FILE) as { fired?: unknown } | null
  return new Set(
    Array.isArray(saved?.fired) ? saved.fired.filter((key) => typeof key === 'string') : []
  )
}

function saveFired(): void {
  try {
    writeKinJson(FIRED_FILE, { fired: [...fired] })
  } catch (error) {
    console.warn('[kin-calendar] could not save shown alerts:', error)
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
    saveFired()
  }
  scheduleAlerts()
}

function scheduleAlerts(): void {
  if (alertTimer) {
    clearTimeout(alertTimer)
    alertTimer = null
  }
  if (!started || kinGoogleSession().status !== 'connected') {
    return
  }
  const next = nextMeetingAlertAt(meetings, fired, Date.now())
  if (next === null) {
    return
  }
  alertTimer = setTimeout(alertTick, Math.max(0, Math.min(next - Date.now(), MAX_TIMER_MS)))
}

async function readCalendar(): Promise<void> {
  const reader = account
  try {
    const now = Date.now()
    const answer = await fetchPrimaryEvents(kinGoogleToken, now)
    if (reader !== account) {
      return
    }
    meetings = toMeetings(answer.items)
    lastSyncAt = now
    syncError = null
    keepKinGoogleEmail(answer.email)
  } catch (error) {
    // When Google ended the sign-in, the session tells the user that.
    if (reader === account && kinGoogleSession().status === 'connected') {
      syncError = (error as Error).message
    }
  }
}

async function syncNow(): Promise<void> {
  if (kinGoogleSession().status !== 'connected') {
    return
  }
  if (!syncing) {
    const run = readCalendar().finally(() => {
      if (syncing === run) {
        syncing = null
      }
      broadcast()
      scheduleAlerts()
    })
    syncing = run
  }
  return syncing
}

function onGoogle(event: KinGoogleEvent): void {
  if (event !== 'changed') {
    account += 1
    syncing = null
    syncError = null
  }
  if (event === 'out') {
    meetings = []
    lastSyncAt = null
  }
  broadcast()
  scheduleAlerts()
  if (event === 'in') {
    void syncNow()
  }
}

export async function runKinCalendarAction(action: KinCalendarAction): Promise<KinCalendarState> {
  await (action === 'refresh' ? syncNow() : runKinGoogleAction(action))
  return currentState()
}

export function getKinCalendarState(sender: Electron.WebContents): KinCalendarState {
  if (!subscribers.has(sender.id)) {
    subscribers.add(sender.id)
    sender.once('destroyed', () => subscribers.delete(sender.id))
  }
  return currentState()
}

/** A click on a meeting alert in Kin Notch: same as a click on its toast. */
export function openKinMeeting(key: string): void {
  openMeeting(meetings.find((m) => m.key === key))
}

/** The renderer asks by key; only a link Google gave for a known meeting is opened. */
export function joinKinMeeting(key: string): void {
  const meeting = meetings.find((m) => m.key === key)
  if (meeting?.joinUrl) {
    openMeeting(meeting)
  }
}

/** The event's page in Google Calendar, for all that Kin does not change. */
export function openKinEventPage(key: string): void {
  openEventPage(meetings.find((m) => m.key === key))
}

/** Adds, changes or deletes one event. Before the answer, the list shows what Google has now. */
export async function changeKinEvent(change: unknown): Promise<KinEventResult> {
  const result = await runKinEventChange(kinGoogleToken, change)
  if (result.ok || result.reason !== 'error') {
    // A sync that runs now can have the list from before the change.
    await syncing
    await syncNow()
  }
  return result
}

/** Call once when the app is ready, after the Google session. */
export function startKinCalendar(): void {
  if (started) {
    return
  }
  started = true
  onKinGoogle(onGoogle)
  fired = loadFired()
  pollTimer = setInterval(() => void syncNow(), POLL_MS)
  // Let the window appear first, then read the calendar.
  setTimeout(() => void syncNow(), 3000)
  const wake = (): void => void syncNow()
  powerMonitor.on('resume', wake)
  powerMonitor.on('unlock-screen', wake)
  app.once('will-quit', () => {
    started = false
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
