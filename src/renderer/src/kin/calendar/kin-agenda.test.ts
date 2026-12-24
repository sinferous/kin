import { describe, expect, it } from 'vitest'
import type { KinMeeting } from '../../../../shared/kin/kin-calendar-types'
import { kinMeeting } from '../../../../shared/kin/testing/kin-meeting.test-fixture'
import { agendaDays, eventWhen, savedOutside } from './kin-agenda'

const NOW = new Date(2026, 11, 10, 10, 0).getTime() // 10 Dec 2026, 10:00 local
const H = 60 * 60_000

const meeting = (key: string, startMs: number, more: Partial<KinMeeting> = {}): KinMeeting =>
  kinMeeting(startMs, { key, ...more })

describe('agendaDays', () => {
  it('groups by local day, earliest first, skipping events already over', () => {
    const days = agendaDays(
      [
        meeting('tomorrow', NOW + 24 * H),
        meeting('ended', NOW - 3 * H),
        meeting('later today', NOW + 2 * H),
        meeting('late ongoing', NOW - H / 4)
      ],
      NOW
    )
    expect(days.map((d) => d.label)).toEqual(['Today', 'Tomorrow'])
    expect(days[0].items.map((m) => m.key)).toEqual(['late ongoing', 'later today'])
  })

  it('includes events through the end of the month and drops the next month', () => {
    const nextMonth = new Date(2027, 0, 2, 9, 0).getTime()
    const days = agendaDays(
      [meeting('dec 30', new Date(2026, 11, 30, 9).getTime()), meeting('jan', nextMonth)],
      NOW
    )
    expect(days.flatMap((d) => d.items.map((m) => m.key))).toEqual(['dec 30'])
  })

  it('shows two weeks ahead when the month is almost over', () => {
    const late = new Date(2026, 11, 24, 10).getTime()
    const days = agendaDays(
      [
        meeting('jan 7', new Date(2027, 0, 7, 9).getTime()),
        meeting('jan 8', new Date(2027, 0, 8, 9).getTime())
      ],
      late
    )
    expect(days.flatMap((d) => d.items.map((m) => m.key))).toEqual(['jan 7'])
  })

  it('keeps all-day events from today on, even when they started earlier', () => {
    const days = agendaDays(
      [
        meeting('holiday', new Date(2026, 11, 8).getTime(), {
          allDay: true,
          endMs: new Date(2026, 11, 9).getTime()
        }),
        meeting('today allday', new Date(2026, 11, 10).getTime(), {
          allDay: true
        })
      ],
      NOW
    )
    expect(days.flatMap((d) => d.items.map((m) => m.key))).toEqual(['today allday'])
  })
})

describe('the words for an event', () => {
  const day = (date: number, hour = 0): number => new Date(2026, 11, date, hour).getTime()

  it('says when it is', () => {
    const when = (startMs: number, endMs: number, allDay = false): string =>
      eventWhen(kinMeeting(startMs, { endMs, allDay }), NOW)
    expect(when(day(10, 11), day(10, 12))).toBe('Today, 11:00 AM to 12:00 PM')
    expect(when(day(10, 23), day(11, 1))).toBe('Today, 11:00 PM to 1:00 AM')
    expect(when(day(11), day(12), true)).toBe('Tomorrow, all day')
    const days = (from: number, to: number): string =>
      [from, to]
        .map((date) =>
          new Date(day(date)).toLocaleDateString([], { day: 'numeric', month: 'short' })
        )
        .join(' to ')
    expect(when(day(11), day(14), true)).toBe(days(11, 13))
    expect(when(day(11, 9), day(13, 17))).toBe(days(11, 13))
  })

  it('tells where a saved event is, but only when the list does not show it', () => {
    const saved = (startMs: number): string | null =>
      savedOutside({ startMs, endMs: startMs + H, allDay: false }, NOW)
    expect(saved(day(12, 9))).toBeNull()
    expect(saved(new Date(2027, 2, 5, 9).getTime())).toMatch(
      /^Saved for .*5.*This list shows today/
    )
    expect(saved(day(9, 9))).toMatch(/^Saved for /)
  })
})
