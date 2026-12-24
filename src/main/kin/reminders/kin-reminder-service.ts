// Kin reminders: keeps the list, shows Windows notifications on time, and catches up on
// alerts missed while Kin was closed or the PC slept.
import { randomUUID } from 'node:crypto'
import { app, Notification, powerMonitor, webContents } from 'electron'
import {
  KIN_REMINDER_CHANNELS,
  type KinReminder,
  type KinReminderChange,
  type KinReminderInput
} from '../../../shared/kin/kin-reminder-types'
import { getTrustedUIRendererWindow } from '../../ipc/ui'
import { safelyRevealWindow } from '../../window/activation/focus-existing-window'
import { loadKinReminders, saveKinReminders } from './kin-reminder-store'
import { canKinNotify } from '../kin-test-run'
import { sendKinNotchAlert } from '../notch/kin-notch-feed'
import {
  advanceIfRepeating,
  describeAlert,
  dueAlerts,
  markFired,
  nextAlertAt,
  nextOccurrence,
  skipPastAlerts
} from './kin-reminder-schedule'

/** Timers wake at least this often, so a changed clock or a long sleep is caught. */
const MAX_TIMER_MS = 60 * 1000
const MAX_TITLE_LENGTH = 300
/** Missed alerts beyond this many show as one summary notification. */
const MAX_SEPARATE_MISSED = 3

let reminders: KinReminder[] = []
let timer: NodeJS.Timeout | null = null
let started = false
const subscribers = new Set<number>()
/** Shown notifications stay referenced until closed, or Windows drops their click handler. */
const shown = new Set<Notification>()

function broadcast(): void {
  for (const id of subscribers) {
    const target = webContents.fromId(id)
    if (!target || target.isDestroyed()) {
      subscribers.delete(id)
      continue
    }
    target.send(KIN_REMINDER_CHANNELS.update, reminders)
  }
}

function persist(): void {
  try {
    saveKinReminders(reminders)
  } catch (error) {
    console.warn('[kin-reminders] could not save reminders:', error)
  }
  broadcast()
}

/** A click on a reminder in Kin Notch: same as a click on its toast. */
export function showKinReminders(): void {
  revealReminders()
}

function revealReminders(): void {
  const window = getTrustedUIRendererWindow()
  if (!window) {
    return
  }
  safelyRevealWindow(window)
  window.webContents.send(KIN_REMINDER_CHANNELS.reveal)
}

function notify(title: string, body: string): void {
  // Kin Notch, when it runs, shows the reminder instead of a Windows toast.
  if (sendKinNotchAlert({ kind: 'reminder', title, body })) {
    return
  }
  if (!canKinNotify()) {
    return
  }
  const notification = new Notification({ title, body, timeoutType: 'never' })
  shown.add(notification)
  const release = (): void => {
    shown.delete(notification)
  }
  notification.on('click', () => {
    revealReminders()
    release()
  })
  notification.on('close', release)
  notification.on('failed', release)
  notification.show()
}

function tick(): void {
  timer = null
  const now = Date.now()
  const alerts = dueAlerts(reminders, now)
  if (alerts.length > 0) {
    const missed = alerts.filter((alert) => alert.missed)
    const onTime = alerts.filter((alert) => !alert.missed)
    for (const alert of onTime) {
      const text = describeAlert(alert)
      notify(text.title, text.body)
    }
    if (missed.length > MAX_SEPARATE_MISSED) {
      notify(
        `${missed.length} reminders missed while Kin was closed`,
        missed.map((alert) => alert.reminder.title).join(' · ')
      )
    } else {
      for (const alert of missed) {
        const text = describeAlert(alert)
        notify(text.title, text.body)
      }
    }
    const fired = new Map(alerts.map((alert) => [alert.reminder.id, alert.offset]))
    reminders = reminders.map((reminder) => {
      const offset = fired.get(reminder.id)
      return offset === undefined ? reminder : advanceIfRepeating(markFired(reminder, offset), now)
    })
    persist()
  }
  schedule()
}

function schedule(): void {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (!started) {
    return
  }
  const next = nextAlertAt(reminders)
  if (next === null) {
    return
  }
  const wait = Math.max(0, Math.min(next - Date.now(), MAX_TIMER_MS))
  timer = setTimeout(tick, wait)
}

function cleanInput(input: KinReminderInput): KinReminderInput | null {
  const title = String(input?.title ?? '')
    .trim()
    .slice(0, MAX_TITLE_LENGTH)
  const dueAt = Number(input?.dueAt)
  if (!title || !Number.isFinite(dueAt)) {
    return null
  }
  return {
    title,
    dueAt,
    kind: input.kind === 'deadline' ? 'deadline' : 'reminder',
    repeat: ['daily', 'weekdays', 'weekly'].includes(input.repeat) ? input.repeat : 'none'
  }
}

function update(id: string, change: (reminder: KinReminder) => KinReminder | null): void {
  reminders = reminders.flatMap((reminder) => {
    if (reminder.id !== id) {
      return [reminder]
    }
    const next = change(reminder)
    return next ? [next] : []
  })
}

export function applyKinReminderChange(change: KinReminderChange): KinReminder[] {
  const now = Date.now()
  switch (change?.type) {
    case 'create': {
      const input = cleanInput(change.input)
      if (input) {
        reminders = [
          ...reminders,
          skipPastAlerts(
            { ...input, id: randomUUID(), createdAt: now, doneAt: null, firedOffsets: [] },
            now
          )
        ]
      }
      break
    }
    case 'edit': {
      const input = cleanInput(change.input)
      if (input) {
        update(change.id, (reminder) =>
          skipPastAlerts({ ...reminder, ...input, doneAt: null, firedOffsets: [] }, now)
        )
      }
      break
    }
    case 'done':
      // A repeating reminder skips to its next time instead of ending.
      update(change.id, (reminder) =>
        reminder.repeat === 'none'
          ? { ...reminder, doneAt: now }
          : skipPastAlerts(
              {
                ...reminder,
                dueAt: nextOccurrence(
                  reminder.dueAt,
                  reminder.repeat,
                  Math.max(now, reminder.dueAt)
                ),
                firedOffsets: []
              },
              now
            )
      )
      break
    case 'undone':
      update(change.id, (reminder) => ({ ...reminder, doneAt: null }))
      break
    case 'snooze':
      if (Number.isFinite(change.until) && change.until > now) {
        update(change.id, (reminder) => ({
          ...reminder,
          dueAt: change.until,
          doneAt: null,
          firedOffsets: kinSnoozeFired(reminder, change.until, now)
        }))
      }
      break
    case 'delete':
      update(change.id, () => null)
      break
    default:
      return reminders
  }
  persist()
  schedule()
  return reminders
}

/** Snoozing keeps only the due-time alert ahead. */
function kinSnoozeFired(reminder: KinReminder, until: number, now: number): number[] {
  return skipPastAlerts({ ...reminder, dueAt: until, firedOffsets: [] }, now).firedOffsets
}

export function listKinReminders(sender: Electron.WebContents): KinReminder[] {
  if (!subscribers.has(sender.id)) {
    subscribers.add(sender.id)
    sender.once('destroyed', () => subscribers.delete(sender.id))
  }
  return reminders
}

/** Loads the list and catches up on missed alerts. Call once when the app is ready. */
export function startKinReminders(): void {
  if (started) {
    return
  }
  started = true
  reminders = loadKinReminders()
  // Let the window appear before catch-up notifications show.
  setTimeout(tick, 5000)
  powerMonitor.on('resume', () => tick())
  powerMonitor.on('unlock-screen', () => tick())
  app.once('will-quit', () => {
    started = false
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  })
}
