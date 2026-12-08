// Kin feature (c1): Google Calendar meeting alerts, shared by main, preload and renderer.
// Kin reads the primary calendar only (scope calendar.readonly) and never writes to it.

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
  /** Windows can't encrypt the sign-in on this PC, so Kin won't keep one. */
  | { status: 'unsupported' }
  /** `hasApp`: a Google app file is saved, so only the sign-in is missing. */
  | { status: 'disconnected'; hasApp: boolean; error: string | null }
  | { status: 'signing-in' }
  | {
      status: 'connected'
      email: string | null
      meetings: KinMeeting[]
      lastSyncAt: number | null
      /** The last refresh failed; the list shown is the one before. */
      error: string | null
    }
  /** Google ended the sign-in (revoked, or the app was removed). */
  | { status: 'reconnect'; email: string | null; reason: string }

export type KinCalendarAction = 'connect' | 'choose-app' | 'cancel' | 'disconnect' | 'refresh'

export const KIN_CALENDAR_ALERT_BEFORE_MS = 10 * 60 * 1000

export const KIN_CALENDAR_CHANNELS = {
  state: 'kin:calendar:state',
  action: 'kin:calendar:action',
  update: 'kin:calendar:update',
  join: 'kin:calendar:join'
} as const
