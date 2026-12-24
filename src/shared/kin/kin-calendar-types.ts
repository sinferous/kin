// Kin feature (c1): Google Calendar, shared by main, preload and renderer.
// Kin reads and changes the primary calendar only.
import type { KinGoogleSession } from './kin-google-types'

/** Google's own events (a birthday, focus time) can only be changed in Google Calendar. */
export type KinEventOwner = 'you' | 'other' | 'google'

/** The title that Kin shows for an event without one. */
export const KIN_NO_TITLE = '(No title)'

export type KinMeeting = {
  /** Google's event id plus its start, so a moved meeting counts as new. */
  key: string
  /** Google's event id. Each day of a repeated event has its own. */
  id: string
  /** What the user sees of it. Kin refuses a change when Google has something else by then. */
  version: string
  title: string
  startMs: number
  endMs: number
  allDay: boolean
  /** Google Meet (or other video call) link, when the event has one. */
  joinUrl: string | null
  /** Its page in Google Calendar. */
  webUrl: string | null
  location: string | null
  owner: KinEventOwner
  /** The user may change it. Somebody else's event can permit that too. */
  canChange: boolean
  repeats: boolean
  /** How many other people are invited. */
  guests: number
}

export type KinEventInput = {
  title: string
  startMs: number
  /** An all-day event ends when the day after it starts. */
  endMs: number
  allDay: boolean
  location: string
}

export type KinEventChange =
  /** The caller makes the id, so a second try does not add a second event. */
  | { type: 'add'; id: string; input: KinEventInput }
  | { type: 'change'; id: string; version: string; input: KinEventInput; emailGuests: boolean }
  | { type: 'delete'; id: string; version: string; emailGuests: boolean }

export type KinEventResult =
  | { ok: true }
  /** `changed`: somebody else changed it at the same time, so Kin did not save. */
  | { ok: false; reason: 'changed' | 'gone' | 'error'; message: string }

export type KinCalendarState =
  | Exclude<KinGoogleSession, { status: 'connected' }>
  | (Extract<KinGoogleSession, { status: 'connected' }> & {
      meetings: KinMeeting[]
      lastSyncAt: number | null
      /** The last refresh failed; the list shown is the one before. */
      error: string | null
    })

export type KinCalendarAction = 'connect' | 'choose-app' | 'cancel' | 'disconnect' | 'refresh'

export const KIN_CALENDAR_ALERT_BEFORE_MS = 10 * 60 * 1000

/** Kin shows events up to here: the end of this month, but always the next 14 days. */
export function kinCalendarEnd(now: number): number {
  const date = new Date(now)
  const month = new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime()
  const days = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 15).getTime()
  return Math.max(month, days)
}

export const KIN_CALENDAR_CHANNELS = {
  state: 'kin:calendar:state',
  action: 'kin:calendar:action',
  update: 'kin:calendar:update',
  join: 'kin:calendar:join',
  openWeb: 'kin:calendar:open-web',
  change: 'kin:calendar:change'
} as const
