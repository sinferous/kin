// Kin reminders: pure scheduling rules (no Electron, no clock reads), so they can be tested.
import {
  KIN_DAY_MS,
  kinAlertOffsets,
  type KinReminder,
  type KinReminderRepeat
} from '../../../shared/kin/kin-reminder-types'
import { formatKinClock } from '../../../shared/kin/kin-time'

/** An alert counts as on time if it fires within this long after its moment. Older ones were missed. */
export const KIN_ON_TIME_WINDOW_MS = 10 * 60 * 1000

export type KinAlert = {
  reminder: KinReminder
  /** ms before dueAt this alert stands for (0 = due now). */
  offset: number
  /** The alert's moment passed while Kin was closed or the PC slept. */
  missed: boolean
}

/** The next moment any alert is due, or null when nothing is pending. */
export function nextAlertAt(reminders: readonly KinReminder[]): number | null {
  let next: number | null = null
  for (const reminder of reminders) {
    if (reminder.doneAt !== null) {
      continue
    }
    for (const offset of kinAlertOffsets(reminder.kind)) {
      if (reminder.firedOffsets.includes(offset)) {
        continue
      }
      const at = reminder.dueAt - offset
      if (next === null || at < next) {
        next = at
      }
    }
  }
  return next
}

/**
 * Alerts due at `now`. When several alerts of one reminder are due at once (Kin was closed),
 * only the latest one shows: a deadline in 30 minutes says "in 30 min", not also "tomorrow".
 */
export function dueAlerts(reminders: readonly KinReminder[], now: number): KinAlert[] {
  const alerts: KinAlert[] = []
  for (const reminder of reminders) {
    if (reminder.doneAt !== null) {
      continue
    }
    const due = kinAlertOffsets(reminder.kind).filter(
      (offset) => !reminder.firedOffsets.includes(offset) && reminder.dueAt - offset <= now
    )
    if (due.length === 0) {
      continue
    }
    const offset = Math.min(...due)
    alerts.push({
      reminder,
      offset,
      missed: now - (reminder.dueAt - offset) > KIN_ON_TIME_WINDOW_MS
    })
  }
  return alerts
}

/** Marks every alert up to and including `offset` as shown. */
export function markFired(reminder: KinReminder, offset: number): KinReminder {
  const fired = kinAlertOffsets(reminder.kind).filter((each) => each >= offset)
  return {
    ...reminder,
    firedOffsets: [...new Set([...reminder.firedOffsets, ...fired])].sort((a, b) => b - a)
  }
}

/** The next due time after `after` for a repeating reminder, keeping its time of day. */
export function nextOccurrence(dueAt: number, repeat: KinReminderRepeat, after: number): number {
  if (repeat === 'none') {
    return dueAt
  }
  const date = new Date(dueAt)
  const step = (): void => {
    if (repeat === 'weekly') {
      date.setDate(date.getDate() + 7)
      return
    }
    date.setDate(date.getDate() + 1)
    if (repeat === 'weekdays') {
      while (date.getDay() === 0 || date.getDay() === 6) {
        date.setDate(date.getDate() + 1)
      }
    }
  }
  // Bound the walk: a reminder untouched for years still lands in a few thousand steps.
  for (let guard = 0; guard < 5000 && date.getTime() <= after; guard++) {
    step()
  }
  return date.getTime()
}

/** After its due-time alert, a repeating reminder moves to its next occurrence. */
export function advanceIfRepeating(reminder: KinReminder, now: number): KinReminder {
  if (reminder.repeat === 'none' || !reminder.firedOffsets.includes(0)) {
    return reminder
  }
  // A daily deadline's 1-day alert would land right now; skip alerts already past.
  return skipPastAlerts(
    { ...reminder, dueAt: nextOccurrence(reminder.dueAt, reminder.repeat, now), firedOffsets: [] },
    now
  )
}

/** Alerts already in the past when a reminder is created or rescheduled are not shown. */
export function skipPastAlerts(reminder: KinReminder, now: number): KinReminder {
  const past = kinAlertOffsets(reminder.kind).filter(
    (offset) => offset > 0 && reminder.dueAt - offset <= now
  )
  return { ...reminder, firedOffsets: past }
}

export function describeAlert(alert: KinAlert): { title: string; body: string } {
  const { reminder, offset, missed } = alert
  const time = formatKinClock(reminder.dueAt)
  if (offset === KIN_DAY_MS) {
    return { title: `Deadline tomorrow: ${reminder.title}`, body: `Due tomorrow at ${time}` }
  }
  if (offset > 0) {
    return { title: `Deadline in 1 hour: ${reminder.title}`, body: `Due at ${time}` }
  }
  if (reminder.kind === 'deadline') {
    return {
      title: `Deadline now: ${reminder.title}`,
      body: missed ? `Was due at ${time}, while Kin was closed` : `Due at ${time}`
    }
  }
  return {
    title: reminder.title,
    body: missed ? `Reminder for ${time}, missed while Kin was closed` : `Reminder · ${time}`
  }
}
