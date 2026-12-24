// Kin feature (c1): Google Calendar, shared by main, preload and renderer.
// Kin reads the primary calendar only.
import type { KinGoogleSession } from './kin-google-types'

export type KinMeeting = {
  /** Google's event id plus its start, so a moved meeting counts as new. */
  key: string
  title: string
  startMs: number
  endMs: number
  allDay: boolean
  /** Google Meet (or other video call) link, when the event has one. */
  joinUrl: string | null
  location: string | null
}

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

export const KIN_CALENDAR_CHANNELS = {
  state: 'kin:calendar:state',
  action: 'kin:calendar:action',
  update: 'kin:calendar:update',
  join: 'kin:calendar:join'
} as const
