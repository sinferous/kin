// Kin feature (c1): the calendar events of the next weeks, grouped by local day.
import {
  kinCalendarEnd,
  type KinEventInput,
  type KinMeeting
} from '../../../../shared/kin/kin-calendar-types'
import { addDays, formatClock, formatDay, startOfDay } from '../reminders/kin-reminder-time'

export type AgendaDay = { key: number; label: string; items: KinMeeting[] }

/** The events up to the last day that Kin shows, by local day, earliest first. */
export function agendaDays(meetings: readonly KinMeeting[], now: number): AgendaDay[] {
  const end = kinCalendarEnd(now)
  const todayStart = startOfDay(now)
  const days = new Map<number, AgendaDay>()
  for (const m of meetings) {
    const dayStart = startOfDay(m.startMs)
    const visible = m.allDay ? dayStart >= todayStart : m.endMs > now
    if (!visible || m.startMs >= end) {
      continue
    }
    let day = days.get(dayStart)
    if (!day) {
      day = { key: dayStart, label: formatDay(dayStart, now), items: [] }
      days.set(dayStart, day)
    }
    day.items.push(m)
  }
  for (const day of days.values()) {
    day.items.sort((a, b) => a.startMs - b.startMs)
  }
  return [...days.values()].sort((a, b) => a.key - b.key)
}

/** "25 Dec" */
export function shortDate(at: number): string {
  return new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })
}

/** The last day on the list. */
export function listedUntil(now: number): string {
  return shortDate(kinCalendarEnd(now) - 1)
}

/** "Today, 10:00 AM to 10:30 AM", "Fri, all day", "24 Dec to 26 Dec". */
export function eventWhen({ startMs, endMs, allDay }: KinMeeting, now: number): string {
  const lastDay = startOfDay(allDay ? Math.max(startMs, addDays(endMs, -1)) : endMs)
  if (lastDay > startOfDay(startMs) && (allDay || endMs - startMs >= 24 * 60 * 60 * 1000)) {
    return `${shortDate(startMs)} to ${shortDate(lastDay)}`
  }
  const day = formatDay(startMs, now)
  return allDay ? `${day}, all day` : `${day}, ${formatClock(startMs)} to ${formatClock(endMs)}`
}

/** Tells the user where a saved event is when it is not on the list. */
export function savedOutside(
  input: Omit<KinEventInput, 'title' | 'location'>,
  now: number
): string | null {
  const over = input.endMs <= now
  return over || input.startMs >= kinCalendarEnd(now)
    ? `Saved for ${shortDate(input.startMs)}. This list shows today until ${listedUntil(now)}.`
    : null
}
