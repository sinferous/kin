import { describe, expect, it } from 'vitest'
import type { KinMeeting } from '../../../../shared/kin/kin-calendar-types'
import { agendaDays } from './kin-agenda'

const NOW = new Date(2026, 11, 10, 10, 0).getTime() // 10 Dec 2026, 10:00 local
const H = 60 * 60_000

const meeting = (key: string, startMs: number, extra: Partial<KinMeeting> = {}): KinMeeting => ({
  key,
  title: key,
  startMs,
  endMs: startMs + H / 2,
  allDay: false,
  joinUrl: null,
  location: null,
  ...extra
})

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
