import { describe, expect, it } from 'vitest'
import { formatKinGigabytes, kinCpuPercent, kinRamStats, sumKinCpuTimes } from './kin-system-stats'

const core = (user: number, sys: number, idle: number) => ({
  times: { user, nice: 0, sys, idle, irq: 0 }
})

describe('sumKinCpuTimes', () => {
  it('adds every core', () => {
    expect(sumKinCpuTimes([core(100, 50, 850), core(200, 0, 800)])).toEqual({
      idle: 1650,
      total: 2000
    })
  })
})

describe('kinCpuPercent', () => {
  it('gives the busy share between two samples', () => {
    expect(kinCpuPercent({ idle: 1000, total: 2000 }, { idle: 1750, total: 3000 })).toBe(25)
  })

  it('is null when no time passed or the counters went back', () => {
    expect(kinCpuPercent({ idle: 10, total: 20 }, { idle: 10, total: 20 })).toBeNull()
    expect(kinCpuPercent({ idle: 500, total: 2000 }, { idle: 400, total: 2100 })).toBeNull()
  })

  it('stays within 0-100', () => {
    expect(kinCpuPercent({ idle: 0, total: 0 }, { idle: 0, total: 100 })).toBe(100)
    expect(kinCpuPercent({ idle: 0, total: 0 }, { idle: 100, total: 100 })).toBe(0)
  })
})

describe('kinRamStats', () => {
  it('gives used bytes and the used share', () => {
    const gb = 1024 ** 3
    expect(kinRamStats(32 * gb, 20 * gb)).toEqual({
      ramPercent: 38,
      ramUsedBytes: 12 * gb,
      ramTotalBytes: 32 * gb
    })
  })

  it('handles odd numbers', () => {
    expect(kinRamStats(0, 0).ramPercent).toBe(0)
    expect(kinRamStats(100, 200).ramUsedBytes).toBe(0)
  })
})

describe('formatKinGigabytes', () => {
  it('shows one decimal', () => {
    expect(formatKinGigabytes(12.44 * 1024 ** 3)).toBe('12.4 GB')
  })
})
