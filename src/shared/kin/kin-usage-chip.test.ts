import { describe, expect, it } from 'vitest'
import type { ProviderRateLimits } from '../agent-usage/rate-limits/rate-limit-types'
import {
  buildKinUsageGroups,
  kinUsageLevel,
  kinUsageResetTimes,
  kinUsageTitle,
  kinUsageWindowLabel
} from './kin-usage-chip'

const NOW = 1_000_000_000_000
const MIN = 60_000

function win(usedPercent: number, windowMinutes: number, resetInMin: number | null) {
  return {
    usedPercent,
    windowMinutes,
    resetsAt: resetInMin === null ? null : NOW + resetInMin * MIN,
    resetDescription: null
  }
}

function limits(extra: Partial<ProviderRateLimits>): ProviderRateLimits {
  return {
    provider: 'claude',
    session: null,
    weekly: null,
    updatedAt: NOW,
    error: null,
    status: 'ok',
    ...extra
  } as ProviderRateLimits
}

describe('kinUsageWindowLabel', () => {
  it('names the usual windows', () => {
    expect(kinUsageWindowLabel(300)).toBe('5h')
    expect(kinUsageWindowLabel(10_080)).toBe('Week')
    expect(kinUsageWindowLabel(43_200)).toBe('Month')
    expect(kinUsageWindowLabel(1440)).toBe('1d')
    expect(kinUsageWindowLabel(0)).toBe('')
  })
})

describe('buildKinUsageGroups', () => {
  it('shows Claude 5h and Week with bars and resets', () => {
    const groups = buildKinUsageGroups(
      limits({ session: win(6, 300, 280), weekly: win(62, 10_080, 5 * 1440) }),
      'used',
      NOW
    )
    expect(groups).toEqual([
      {
        name: 'Claude',
        idle: false,
        windows: [
          {
            key: 'session',
            label: '5h',
            usedPercent: 6,
            shownPercent: 6,
            reset: '4h 40m'
          },
          {
            key: 'weekly',
            label: 'Week',
            usedPercent: 62,
            shownPercent: 62,
            reset: '5d'
          }
        ]
      }
    ])
  })

  it('shows the Left number when the user picked Left, but the bar stays used', () => {
    const [group] = buildKinUsageGroups(limits({ session: win(6, 300, null) }), 'remaining', NOW)!
    expect(group.windows[0]).toMatchObject({
      usedPercent: 6,
      shownPercent: 94,
      reset: ''
    })
  })

  it('groups pools by name and marks an all-zero group idle', () => {
    const bucket = (name: string, windowMinutes: number, usedPercent: number) => ({
      ...win(usedPercent, windowMinutes, 60),
      name,
      group: 'Gemini'
    })
    const groups = buildKinUsageGroups(
      limits({
        provider: 'antigravity',
        buckets: [bucket('weekly', 10_080, 0), bucket('5h', 300, 0)]
      }),
      'used',
      NOW
    )!
    expect(groups).toHaveLength(1)
    expect(groups[0].name).toBe('Gemini')
    expect(groups[0].idle).toBe(true)
    expect(groups[0].windows.map((w) => w.label)).toEqual(['5h', 'Week'])
  })

  it('keeps the regular chip for providers without windows or named pools', () => {
    expect(buildKinUsageGroups(limits({}), 'used', NOW)).toBeNull()
    expect(
      buildKinUsageGroups(
        limits({
          provider: 'cursor',
          buckets: [{ ...win(10, 0, null), name: 'Models' }]
        }),
        'used',
        NOW
      )
    ).toBeNull()
  })
})

describe('kinUsageResetTimes and kinUsageTitle', () => {
  it('lists the reset times and spells each window out on hover', () => {
    const p = limits({
      session: win(6, 300, 280),
      weekly: win(62, 10_080, null)
    })
    expect(kinUsageResetTimes(p)).toEqual([NOW + 280 * MIN, null])
    expect(kinUsageTitle(buildKinUsageGroups(p, 'used', NOW)!, 'used')).toBe(
      'Claude 5h: 6% used, resets in 4h 40m\nClaude Week: 62% used'
    )
  })
})

describe('kinUsageLevel', () => {
  it('is green under 50%, amber from 50%, red from 80%', () => {
    expect(kinUsageLevel(0)).toBe('ok')
    expect(kinUsageLevel(49)).toBe('ok')
    expect(kinUsageLevel(50)).toBe('mid')
    expect(kinUsageLevel(79)).toBe('mid')
    expect(kinUsageLevel(80)).toBe('high')
    expect(kinUsageLevel(100)).toBe('high')
  })
})
