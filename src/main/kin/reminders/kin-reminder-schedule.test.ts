import { describe, expect, it } from 'vitest'
import { KIN_DAY_MS, KIN_HOUR_MS, type KinReminder } from '../../../shared/kin/kin-reminder-types'
import {
  advanceIfRepeating,
  describeAlert,
  dueAlerts,
  markFired,
  nextAlertAt,
  nextOccurrence,
  skipPastAlerts
} from './kin-reminder-schedule'

const NOW = new Date(2026, 11, 7, 12, 0).getTime()
const MIN = 60 * 1000

function reminder(over: Partial<KinReminder>): KinReminder {
  return {
    id: 'r1',
    title: 'Send proposal',
    dueAt: NOW + KIN_HOUR_MS,
    kind: 'reminder',
    repeat: 'none',
    createdAt: NOW,
    doneAt: null,
    firedOffsets: [],
    ...over
  }
}

describe('kin reminder schedule', () => {
  it('fires a reminder once at its due time', () => {
    const r = reminder({})
    expect(dueAlerts([r], NOW)).toEqual([])
    const alerts = dueAlerts([r], r.dueAt)
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({ offset: 0, missed: false })
    const fired = markFired(r, 0)
    expect(dueAlerts([fired], r.dueAt + MIN)).toEqual([])
    expect(nextAlertAt([fired])).toBeNull()
  })

  it('walks a deadline through day, hour and due alerts', () => {
    const due = NOW + 3 * KIN_DAY_MS
    let r = reminder({ kind: 'deadline', dueAt: due })
    expect(nextAlertAt([r])).toBe(due - KIN_DAY_MS)
    r = markFired(r, dueAlerts([r], due - KIN_DAY_MS)[0].offset)
    expect(nextAlertAt([r])).toBe(due - KIN_HOUR_MS)
    r = markFired(r, dueAlerts([r], due - KIN_HOUR_MS)[0].offset)
    expect(nextAlertAt([r])).toBe(due)
  })

  it('shows only the latest alert after Kin was closed, marked missed', () => {
    const due = NOW + 3 * KIN_DAY_MS
    const r = reminder({ kind: 'deadline', dueAt: due })
    const alerts = dueAlerts([r], due + 2 * KIN_HOUR_MS)
    expect(alerts).toHaveLength(1)
    expect(alerts[0]).toMatchObject({ offset: 0, missed: true })
    expect(markFired(r, 0).firedOffsets).toEqual([KIN_DAY_MS, KIN_HOUR_MS, 0])
  })

  it('skips early alerts that are already past when created', () => {
    const r = skipPastAlerts(reminder({ kind: 'deadline', dueAt: NOW + 30 * MIN }), NOW)
    expect(r.firedOffsets).toEqual([KIN_DAY_MS, KIN_HOUR_MS])
    expect(nextAlertAt([r])).toBe(NOW + 30 * MIN)
  })

  it('ignores done reminders', () => {
    const r = reminder({ doneAt: NOW, dueAt: NOW - KIN_HOUR_MS })
    expect(dueAlerts([r], NOW)).toEqual([])
    expect(nextAlertAt([r])).toBeNull()
  })

  it('moves repeating reminders to the next occurrence, keeping the time of day', () => {
    const friday = new Date(2026, 11, 11, 9, 30).getTime()
    expect(new Date(nextOccurrence(friday, 'daily', friday)).getDate()).toBe(12)
    const monday = new Date(nextOccurrence(friday, 'weekdays', friday))
    expect([monday.getDay(), monday.getHours(), monday.getMinutes()]).toEqual([1, 9, 30])
    expect(new Date(nextOccurrence(friday, 'weekly', friday)).getDate()).toBe(18)
    // Long closed: lands on the first time after now, not on a stale one.
    const later = friday + 10 * KIN_DAY_MS + 1
    expect(nextOccurrence(friday, 'daily', later)).toBeGreaterThan(later)
  })

  it('does not fire a daily deadline 1-day alert right after it rolls over', () => {
    const due = NOW
    const r = markFired(reminder({ kind: 'deadline', repeat: 'daily', dueAt: due }), 0)
    const next = advanceIfRepeating(r, due)
    expect(next.dueAt).toBe(due + KIN_DAY_MS)
    expect(dueAlerts([next], due + MIN)).toEqual([])
    expect(nextAlertAt([next])).toBe(next.dueAt - KIN_HOUR_MS)
  })

  it('words alerts plainly', () => {
    const r = reminder({ kind: 'deadline', title: 'Tax filing' })
    expect(describeAlert({ reminder: r, offset: KIN_DAY_MS, missed: false }).title).toBe(
      'Deadline tomorrow: Tax filing'
    )
    expect(describeAlert({ reminder: r, offset: 0, missed: true }).body).toContain(
      'while Kin was closed'
    )
  })
})
