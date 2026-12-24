// Kin reminders: time helpers for the Today column (local time, 12-hour clock).
import { formatKinClock, kinDateText } from '../../../../shared/kin/kin-time'

export function startOfDay(at: number): number {
  const date = new Date(at)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

export function atTime(dayStart: number, hours: number, minutes = 0): number {
  const date = new Date(dayStart)
  date.setHours(hours, minutes, 0, 0)
  return date.getTime()
}

export function addDays(at: number, days: number): number {
  const date = new Date(at)
  date.setDate(date.getDate() + days)
  return date.getTime()
}

export function formatClock(at: number): string {
  return formatKinClock(at)
}

/** "Tomorrow", "Wed", or "12 Dec" for dates further out. */
export function formatDay(at: number, now: number): string {
  const days = Math.round((startOfDay(at) - startOfDay(now)) / 86_400_000)
  if (days === 0) {
    return 'Today'
  }
  if (days === 1) {
    return 'Tomorrow'
  }
  if (days === -1) {
    return 'Yesterday'
  }
  if (days > 1 && days < 7) {
    return new Date(at).toLocaleDateString([], { weekday: 'short' })
  }
  return new Date(at).toLocaleDateString([], { day: 'numeric', month: 'short' })
}

/** Value for <input type="date">. */
export function toDateInput(at: number): string {
  return kinDateText(at)
}

/** Value for <input type="time"> (always 24-hour "HH:mm"; the field itself shows AM/PM). */
export function toTimeInput(at: number): string {
  const date = new Date(at)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** Joins the two inputs back into ms, or null when either is empty or invalid. */
export function fromInputs(dateValue: string, timeValue: string): number | null {
  const [year, month, day] = dateValue.split('-').map(Number)
  const [hours, minutes] = timeValue.split(':').map(Number)
  if (![year, month, day, hours, minutes].every(Number.isFinite)) {
    return null
  }
  return new Date(year, month - 1, day, hours, minutes, 0, 0).getTime()
}

export type QuickTime = { label: string; at: number }

/** One-click times for a new reminder. */
export function quickTimes(now: number): QuickTime[] {
  const today = startOfDay(now)
  const inHour = Math.ceil((now + 60 * 60 * 1000) / (5 * 60 * 1000)) * 5 * 60 * 1000
  const evening = atTime(today, 18)
  const tomorrowMorning = atTime(addDays(today, 1), 9)
  const times: QuickTime[] = [{ label: 'In 1 hour', at: inHour }]
  if (evening - now > 60 * 60 * 1000) {
    times.push({ label: 'Today 6 PM', at: evening })
  }
  times.push({ label: 'Tomorrow 9 AM', at: tomorrowMorning })
  return times
}

/** Inside a sentence: "today, 3:12 PM", but "Dec 12, 3:12 PM". */
export function formatDayInText(at: number, now: number): string {
  const day = formatDay(at, now).replace(/^(?:Today|Yesterday|Tomorrow)$/, (word) =>
    word.toLowerCase()
  )
  return `${day}, ${formatClock(at)}`
}
