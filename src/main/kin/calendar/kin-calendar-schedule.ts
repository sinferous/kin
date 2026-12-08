// Kin calendar: pure rules (no Electron, no clock reads), so they can be tested.
import {
  KIN_CALENDAR_ALERT_BEFORE_MS,
  type KinMeeting
} from '../../../shared/kin/kin-calendar-types'
import { formatKinClock } from '../../../shared/kin/kin-time'

/** A late alert still shows until this long after the meeting started. */
export const KIN_LATE_ALERT_MS = 5 * 60 * 1000

/** The slice of Google's event resource Kin asks for (see the `fields` parameter). */
export type GoogleEventLite = {
  id?: string
  status?: string
  summary?: string
  location?: string
  hangoutLink?: string
  start?: { dateTime?: string; date?: string }
  end?: { dateTime?: string; date?: string }
  attendees?: { self?: boolean; responseStatus?: string }[]
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] }
}

function httpsUrl(value: string | undefined): string | null {
  if (!value) {
    return null
  }
  try {
    return new URL(value).protocol === 'https:' ? value : null
  } catch {
    return null
  }
}

/** Google's events into Kin's meetings: no cancelled ones, none you declined, sorted by start. */
export function toMeetings(items: readonly GoogleEventLite[]): KinMeeting[] {
  const meetings: KinMeeting[] = []
  for (const item of items) {
    if (!item.id || item.status === 'cancelled') {
      continue
    }
    if (item.attendees?.some((a) => a.self && a.responseStatus === 'declined')) {
      continue
    }
    const allDay = !item.start?.dateTime
    const startMs = Date.parse(item.start?.dateTime ?? `${item.start?.date ?? ''}T00:00:00`)
    const endMs = Date.parse(item.end?.dateTime ?? `${item.end?.date ?? ''}T00:00:00`)
    if (!Number.isFinite(startMs)) {
      continue
    }
    const video = item.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')
    meetings.push({
      key: `${item.id}|${startMs}`,
      title: item.summary?.trim() || '(No title)',
      startMs,
      endMs: Number.isFinite(endMs) ? endMs : startMs,
      allDay,
      joinUrl: httpsUrl(item.hangoutLink) ?? httpsUrl(video?.uri),
      location: item.location?.trim() || null
    })
  }
  return meetings.sort((a, b) => a.startMs - b.startMs)
}

export type KinMeetingAlert = { meeting: KinMeeting; late: boolean }

/** Timed meetings whose alert moment (10 min before) has come and not yet shown. */
export function dueMeetingAlerts(
  meetings: readonly KinMeeting[],
  fired: ReadonlySet<string>,
  now: number
): KinMeetingAlert[] {
  return meetings
    .filter(
      (m) =>
        !m.allDay &&
        !fired.has(m.key) &&
        m.startMs - KIN_CALENDAR_ALERT_BEFORE_MS <= now &&
        now <= m.startMs + KIN_LATE_ALERT_MS
    )
    .map((meeting) => ({ meeting, late: now > meeting.startMs }))
}

/** The next moment an alert is due, or null. */
export function nextMeetingAlertAt(
  meetings: readonly KinMeeting[],
  fired: ReadonlySet<string>,
  now: number
): number | null {
  let next: number | null = null
  for (const m of meetings) {
    if (m.allDay || fired.has(m.key) || m.startMs + KIN_LATE_ALERT_MS < now) {
      continue
    }
    const at = Math.max(now, m.startMs - KIN_CALENDAR_ALERT_BEFORE_MS)
    if (next === null || at < next) {
      next = at
    }
  }
  return next
}

/** Shown-alert keys of meetings from the last day; a key ends with the meeting's start time. */
export function recentAlertKeys(keys: Iterable<string>, now: number): Set<string> {
  const kept = new Set<string>()
  for (const key of keys) {
    const start = Number(key.slice(key.lastIndexOf('|') + 1))
    if (Number.isFinite(start) && start >= now - 24 * 60 * 60 * 1000) {
      kept.add(key)
    }
  }
  return kept
}

export function describeMeetingAlert(
  alert: KinMeetingAlert,
  now: number
): {
  title: string
  body: string
} {
  const { meeting } = alert
  const minutes = Math.round((meeting.startMs - now) / 60_000)
  const when = alert.late
    ? `Started at ${formatKinClock(meeting.startMs)}`
    : minutes <= 0
      ? `Starting now · ${formatKinClock(meeting.startMs)}`
      : `In ${minutes} min · ${formatKinClock(meeting.startMs)}`
  const where = meeting.joinUrl
    ? ' · click to join'
    : meeting.location
      ? ` · ${meeting.location}`
      : ''
  return { title: meeting.title, body: `${when}${where}` }
}

/** Google "Desktop app" OAuth client file: client id and secret, or why it isn't one. */
export function parseGoogleClientFile(
  text: string
): { ok: true; clientId: string; clientSecret: string } | { ok: false; message: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, message: 'That file is not a Google app file (it is not JSON).' }
  }
  const root = parsed as { installed?: Record<string, unknown>; web?: unknown }
  if (!root || typeof root !== 'object') {
    return { ok: false, message: 'That file is not a Google app file.' }
  }
  if (!root.installed) {
    return {
      ok: false,
      message: root.web
        ? 'This is a "Web application" client. Create a "Desktop app" client and download its file.'
        : 'That file is not a Google app file. Download the JSON of a "Desktop app" OAuth client.'
    }
  }
  const clientId = root.installed.client_id
  const clientSecret = root.installed.client_secret
  if (typeof clientId !== 'string' || !clientId.endsWith('.apps.googleusercontent.com')) {
    return { ok: false, message: 'The file has no Google client id.' }
  }
  if (typeof clientSecret !== 'string' || clientSecret.length === 0) {
    return { ok: false, message: 'The file has no client secret.' }
  }
  return { ok: true, clientId, clientSecret }
}
