// Kin reminders: one JSON file in the profile folder (userData/kin/reminders.json).
// Writes go to a temp file first, then replace the old file, so a crash never leaves half a file.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import type { KinReminder } from '../../../shared/kin/kin-reminder-types'

type ReminderFile = { version: 1; reminders: KinReminder[] }

function filePath(): string {
  return path.join(app.getPath('userData'), 'kin', 'reminders.json')
}

function isReminder(value: unknown): value is KinReminder {
  const r = value as KinReminder
  return (
    typeof r === 'object' &&
    r !== null &&
    typeof r.id === 'string' &&
    typeof r.title === 'string' &&
    typeof r.dueAt === 'number' &&
    (r.kind === 'reminder' || r.kind === 'deadline') &&
    Array.isArray(r.firedOffsets)
  )
}

export function loadKinReminders(): KinReminder[] {
  try {
    const parsed = JSON.parse(readFileSync(filePath(), 'utf8')) as ReminderFile
    return Array.isArray(parsed.reminders)
      ? parsed.reminders.filter(isReminder).map((r) => ({
          ...r,
          repeat: r.repeat ?? 'none',
          doneAt: r.doneAt ?? null
        }))
      : []
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('[kin-reminders] could not read reminders file:', error)
    }
    return []
  }
}

export function saveKinReminders(reminders: readonly KinReminder[]): void {
  const target = filePath()
  mkdirSync(path.dirname(target), { recursive: true })
  const temp = `${target}.tmp`
  const body: ReminderFile = { version: 1, reminders: [...reminders] }
  writeFileSync(temp, JSON.stringify(body, null, 2), 'utf8')
  renameSync(temp, target)
}
