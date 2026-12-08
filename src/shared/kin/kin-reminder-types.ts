// Kin feature (b): reminders and deadlines, shared by main, preload and renderer.

export type KinReminderKind = 'reminder' | 'deadline'
export type KinReminderRepeat = 'none' | 'daily' | 'weekdays' | 'weekly'

export type KinReminder = {
  id: string
  title: string
  /** When it is due, in ms since epoch. */
  dueAt: number
  kind: KinReminderKind
  repeat: KinReminderRepeat
  createdAt: number
  /** Set when done; a done reminder never alerts again. */
  doneAt: number | null
  /** Alerts already shown for the current dueAt, as ms before dueAt (0 = at the due time). */
  firedOffsets: number[]
}

export type KinReminderInput = {
  title: string
  dueAt: number
  kind: KinReminderKind
  repeat: KinReminderRepeat
}

export type KinReminderChange =
  | { type: 'create'; input: KinReminderInput }
  | { type: 'edit'; id: string; input: KinReminderInput }
  | { type: 'done'; id: string }
  | { type: 'undone'; id: string }
  | { type: 'snooze'; id: string; until: number }
  | { type: 'delete'; id: string }

export const KIN_HOUR_MS = 60 * 60 * 1000
export const KIN_DAY_MS = 24 * KIN_HOUR_MS

/** A reminder alerts at its due time; a deadline also alerts 1 day and 1 hour before. */
export function kinAlertOffsets(kind: KinReminderKind): number[] {
  return kind === 'deadline' ? [KIN_DAY_MS, KIN_HOUR_MS, 0] : [0]
}

export const KIN_REMINDER_CHANNELS = {
  list: 'kin:reminders:list',
  change: 'kin:reminders:change',
  update: 'kin:reminders:update',
  reveal: 'kin:reminders:reveal'
} as const
