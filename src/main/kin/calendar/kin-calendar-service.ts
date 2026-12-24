// Kin calendar: reads the primary Google Calendar every few minutes and shows a Windows
// notification 10 minutes before each meeting. Clicking it opens the meeting link.
import { app } from 'electron'
import {
  KIN_CALENDAR_CHANNELS,
  type KinCalendarAction,
  type KinCalendarState,
  type KinEventResult,
  type KinMeeting
} from '../../../shared/kin/kin-calendar-types'
import { KinGoogleFeed } from '../google/kin-google-feed'
import {
  keepKinGoogleEmail,
  kinGoogleSession,
  kinGoogleToken,
  runKinGoogleAction
} from '../google/kin-google-session'
import { readKinJson, writeKinJson } from '../kin-json-file'
import { KinSubscribers } from '../kin-subscribers'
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

const MAX_TIMER_MS = 60 * 1000
const FIRED_FILE = 'calendar-alerts.json'

let fired = new Set<string>()
let alertTimer: NodeJS.Timeout | null = null
let started = false
const subscribers = new KinSubscribers<KinCalendarState>(KIN_CALENDAR_CHANNELS.update)
const feed = new KinGoogleFeed<{ meetings: KinMeeting[]; email: string | null }>({
  empty: { meetings: [], email: null },
  // To read the calendar is part of each sign-in.
  allowed: () => true,
  read: async (now) => {
    const { items, email } = await fetchPrimaryEvents(kinGoogleToken, now)
    return { meetings: toMeetings(items), email }
  },
  onUpdate: (fresh) => {
    if (fresh) {
      keepKinGoogleEmail(feed.data.email)
    }
    subscribers.send(currentState())
    scheduleAlerts()
  }
})

function currentState(): KinCalendarState {
  const session = kinGoogleSession()
  return session.status === 'connected'
    ? {
        ...session,
        meetings: feed.data.meetings,
        lastSyncAt: feed.lastSyncAt,
        error: feed.error?.message ?? null
      }
    : session
}

const meetingOf = (key: string): KinMeeting | undefined =>
  feed.data.meetings.find((m) => m.key === key)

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
  const alerts = dueMeetingAlerts(feed.data.meetings, fired, now)
  if (alerts.length > 0) {
    for (const alert of alerts) {
      const text = describeMeetingAlert(alert, now)
      notifyMeeting(alert.meeting, text, meetingOf)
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
  const next = nextMeetingAlertAt(feed.data.meetings, fired, Date.now())
  if (next === null) {
    return
  }
  alertTimer = setTimeout(alertTick, Math.max(0, Math.min(next - Date.now(), MAX_TIMER_MS)))
}

export async function runKinCalendarAction(action: KinCalendarAction): Promise<KinCalendarState> {
  await (action === 'refresh' ? feed.sync() : runKinGoogleAction(action))
  return currentState()
}

export function getKinCalendarState(sender: Electron.WebContents): KinCalendarState {
  subscribers.add(sender)
  return currentState()
}

/** A click on a meeting alert in Kin Notch: same as a click on its toast. */
export function openKinMeeting(key: string): void {
  openMeeting(meetingOf(key))
}

/** The renderer asks by key; only a link Google gave for a known meeting is opened. */
export function joinKinMeeting(key: string): void {
  const meeting = meetingOf(key)
  if (meeting?.joinUrl) {
    openMeeting(meeting)
  }
}

/** The event's page in Google Calendar, for all that Kin does not change. */
export function openKinEventPage(key: string): void {
  openEventPage(meetingOf(key))
}

/** Adds, changes or deletes one event. Before the answer, the list shows what Google has now. */
export async function changeKinEvent(change: unknown): Promise<KinEventResult> {
  const result = await feed.change(() => runKinEventChange(kinGoogleToken, change))
  if (result.ok || result.reason !== 'error') {
    await feed.sync()
  }
  return result
}

/** Call once when the app is ready, after the Google session. */
export function startKinCalendar(): void {
  if (started) {
    return
  }
  started = true
  fired = loadFired()
  feed.start()
  app.once('will-quit', () => {
    started = false
    if (alertTimer) {
      clearTimeout(alertTimer)
      alertTimer = null
    }
  })
}
