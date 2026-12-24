import { describe, expect, it } from 'vitest'
import { KIN_AWAY_MS, nextKinAwayState, readKinAwayState, type KinAwayState } from './kin-away'

const HOUR = 60 * 60_000
const T = new Date(2026, 11, 24, 8, 0).getTime()
const state = (more: Partial<KinAwayState> = {}): KinAwayState => ({
  seen: T - 8 * HOUR,
  away: null,
  back: 0,
  ...more
})

describe('nextKinAwayState', () => {
  it('follows the user while they work', () => {
    const next = nextKinAwayState(state({ seen: T - 60_000 }), T, T)
    expect(next).toEqual({ seen: T, away: null, back: 0 })
    // Idle: nothing changes, so nothing is written.
    expect(nextKinAwayState(next, T, T + 3 * HOUR)).toBe(next)
  })

  it('sees the first sign after a night', () => {
    const asleep = state()
    expect(nextKinAwayState(asleep, asleep.seen, T)).toBe(asleep)
    expect(nextKinAwayState(asleep, T, T)).toEqual({
      seen: T,
      away: { from: T - 8 * HOUR, to: T, before: 0 },
      back: T
    })
  })

  it('does not count a meal', () => {
    const next = nextKinAwayState(state({ seen: T - KIN_AWAY_MS + 1 }), T, T)
    expect(next.away).toBeNull()
  })

  it('knows when the card before was', () => {
    const later = nextKinAwayState(state({ seen: T, back: T }), T + 6 * HOUR, T + 6 * HOUR)
    expect(later.away).toEqual({ from: T, to: T + 6 * HOUR, before: T })
  })

  it('takes the card away in the evening', () => {
    const away = { from: T - 8 * HOUR, to: T, before: 0 }
    const day = state({ seen: T + 9 * HOUR, away })
    expect(nextKinAwayState(day, T + 9 * HOUR, T + 9 * HOUR).away).toBe(away)
    expect(nextKinAwayState(day, T + 10 * HOUR, T + 10 * HOUR).away).toBeNull()
  })
})

describe('readKinAwayState', () => {
  it('starts now when there is no file, or a wrong one', () => {
    for (const value of [null, 'x', {}, { seen: 'x', away: { from: 1 } }, { seen: T + HOUR }]) {
      expect(readKinAwayState(value, T)).toEqual({ seen: T, away: null, back: 0 })
    }
  })

  it('reads what it wrote', () => {
    const saved = state({ away: { from: T - 9 * HOUR, to: T - HOUR, before: 5 }, back: T - HOUR })
    expect(readKinAwayState(JSON.parse(JSON.stringify(saved)), T)).toEqual(saved)
  })
})
