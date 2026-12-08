// Kin: whole-PC CPU and RAM bars at the left of the status bar ("CPU ▬ 12%  RAM ▬▬ 35%").
// Asks main every 2 s while the window is visible; hover shows GB used, free and total.
import React, { useEffect, useState } from 'react'
import { formatKinGigabytes, type KinSystemStats } from '../../../../shared/kin/kin-system-stats'
import { UsageBar } from '@/components/status-bar/usage/usage-meter'
import { cn } from '@/lib/class-names'
import { KIN_USAGE_HIGH_PERCENT } from '../../../../shared/kin/kin-usage-chip'

const SAMPLE_MS = 2000

function useKinSystemStats(): KinSystemStats | null {
  const [stats, setStats] = useState<KinSystemStats | null>(null)
  useEffect(() => {
    const api = window.api?.kin?.system
    if (!api) {
      return
    }
    let disposed = false
    let timer: number | undefined
    const tick = async (): Promise<void> => {
      if (!document.hidden) {
        try {
          const next = await api.sample()
          if (!disposed) {
            setStats(next)
          }
        } catch {
          // Main not ready yet: try again on the next tick.
        }
      }
      if (!disposed) {
        timer = window.setTimeout(() => void tick(), SAMPLE_MS)
      }
    }
    void tick()
    return () => {
      disposed = true
      window.clearTimeout(timer)
    }
  }, [])
  return stats
}

function Meter({ label, percent }: { label: string; percent: number | null }): React.JSX.Element {
  return (
    <span className="kin-usage-window">
      <span className="kin-usage-label">{label}</span>
      <UsageBar
        usedPercent={percent ?? 0}
        display="used"
        className={cn('kin-usage-bar', (percent ?? 0) >= KIN_USAGE_HIGH_PERCENT && 'is-high')}
        trackClassName="kin-usage-track"
      />
      <span className="kin-usage-pct">{percent === null ? '--' : `${percent}%`}</span>
    </span>
  )
}

export function KinSystemStatsSegment(): React.JSX.Element | null {
  const stats = useKinSystemStats()
  if (!stats) {
    return null
  }
  const free = stats.ramTotalBytes - stats.ramUsedBytes
  const title = [
    `CPU: ${stats.cpuPercent ?? '--'}% busy`,
    `RAM: ${formatKinGigabytes(stats.ramUsedBytes)} used, ${formatKinGigabytes(free)} free of ${formatKinGigabytes(stats.ramTotalBytes)}`
  ].join('\n')
  return (
    <span className="kin-usage-chip kin-sys-stats" data-kin-sys-stats="" title={title}>
      <Meter label="CPU" percent={stats.cpuPercent} />
      <Meter label="RAM" percent={stats.ramPercent} />
    </span>
  )
}
