// Kin feature (c1): the rest of this month's calendar events, grouped by local day.
import type { KinMeeting } from '../../../../shared/kin/kin-calendar-types'
import { formatDay, startOfDay } from '../reminders/kin-reminder-time'

export type AgendaDay = { key: number; label: string; items: KinMeeting[] }

/** Groups the rest of this month's events by local day, earliest first. */
export function agendaDays(meetings: readonly KinMeeting[], now: number): AgendaDay[] {
  const monthEnd = new Date(now)
  const endOfMonthMs = new Date(monthEnd.getFullYear(), monthEnd.getMonth() + 1, 1).getTime()
  const todayStart = startOfDay(now)
  const days = new Map<number, AgendaDay>()
  for (const m of meetings) {
    const dayStart = startOfDay(m.startMs)
    const visible = m.allDay ? dayStart >= todayStart : m.endMs > now
    if (!visible || m.startMs >= endOfMonthMs) {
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
