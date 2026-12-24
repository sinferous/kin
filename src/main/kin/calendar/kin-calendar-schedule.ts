// Kin calendar: pure rules (no Electron, no clock reads), so they can be tested.
import {
  KIN_CALENDAR_ALERT_BEFORE_MS,
  KIN_NO_TITLE,
  type KinEventOwner,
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
  htmlLink?: string
  start?: { dateTime?: string; date?: string }
  end?: { dateTime?: string; date?: string }
  attendees?: { self?: boolean; responseStatus?: string; resource?: boolean }[]
  organizer?: { self?: boolean }
  guestsCanModify?: boolean
  /** A copy that Google does not let anybody change. */
  locked?: boolean
  eventType?: string
  recurringEventId?: string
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

/** A page of Google Calendar, and nothing else. */
function googleCalendarUrl(value: string | undefined): string | null {
  const url = httpsUrl(value)
  return url && ['www.google.com', 'calendar.google.com'].includes(new URL(url).host) ? url : null
}

/** The times of an event in ms. The end of an all-day event is the start of the day after it. */
export function eventTimes({ start, end }: GoogleEventLite): { startMs: number; endMs: number } {
  const startMs = Date.parse(start?.dateTime ?? `${start?.date ?? ''}T00:00:00`)
  const endMs = Date.parse(end?.dateTime ?? `${end?.date ?? ''}T00:00:00`)
  return { startMs, endMs: Number.isFinite(endMs) ? endMs : startMs }
}

/** The other people; a meeting room is not one. */
export function guestCount(item: GoogleEventLite): number {
  return (item.attendees ?? []).filter((each) => !each.self && !each.resource).length
}

/** What the user sees of an event, to find out if it is still the same. */
export function eventVersion(item: GoogleEventLite): string {
  const { startMs, endMs } = eventTimes(item)
  const allDay = !item.start?.dateTime
  return JSON.stringify([
    item.summary?.trim() ?? '',
    item.location?.trim() ?? '',
    startMs,
    endMs,
    allDay,
    guestCount(item)
  ])
}

function ownerOf(item: GoogleEventLite): KinEventOwner {
  if (item.locked || (item.eventType ?? 'default') !== 'default') {
    return 'google'
  }
  return !item.organizer || item.organizer.self ? 'you' : 'other'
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
    const { startMs, endMs } = eventTimes(item)
    if (!Number.isFinite(startMs)) {
      continue
    }
    const video = item.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')
    const owner = ownerOf(item)
    meetings.push({
      key: `${item.id}|${startMs}`,
      id: item.id,
      version: eventVersion(item),
      title: item.summary?.trim() || KIN_NO_TITLE,
      startMs,
      endMs,
      allDay: !item.start?.dateTime,
      joinUrl: httpsUrl(item.hangoutLink) ?? httpsUrl(video?.uri),
      webUrl: googleCalendarUrl(item.htmlLink),
      location: item.location?.trim() || null,
      owner,
      canChange: owner === 'you' || (owner === 'other' && item.guestsCanModify === true),
      repeats: item.recurringEventId !== undefined,
      guests: guestCount(item)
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
