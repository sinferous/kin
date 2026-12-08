// Kin: whole-PC CPU and RAM use for the status bar (same numbers as Task Manager).

export type KinSystemStats = {
  /** CPU busy since the last sample, 0-100; null on the first sample. */
  cpuPercent: number | null
  /** RAM in use, 0-100. */
  ramPercent: number
  ramUsedBytes: number
  ramTotalBytes: number
}

/** Summed CPU times of all cores, as os.cpus() gives them per core. */
export type KinCpuTimes = { idle: number; total: number }

export const KIN_SYSTEM_CHANNELS = {
  /** () => KinSystemStats */
  sample: 'kin:sys:stats'
} as const

type CoreTimes = {
  user: number
  nice: number
  sys: number
  idle: number
  irq: number
}

export function sumKinCpuTimes(cores: readonly { times: CoreTimes }[]): KinCpuTimes {
  let idle = 0
  let total = 0
  for (const { times } of cores) {
    idle += times.idle
    total += times.user + times.nice + times.sys + times.idle + times.irq
  }
  return { idle, total }
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)))
}

/** Busy share between two samples; null when no time passed or the counters went back. */
export function kinCpuPercent(previous: KinCpuTimes, next: KinCpuTimes): number | null {
  const total = next.total - previous.total
  const idle = next.idle - previous.idle
  if (total <= 0 || idle < 0) {
    return null
  }
  return clampPercent((1 - idle / total) * 100)
}

export function kinRamStats(
  totalBytes: number,
  freeBytes: number
): Pick<KinSystemStats, 'ramPercent' | 'ramUsedBytes' | 'ramTotalBytes'> {
  const total = Math.max(0, totalBytes)
  const used = Math.min(total, Math.max(0, total - freeBytes))
  return {
    ramPercent: total > 0 ? clampPercent((used / total) * 100) : 0,
    ramUsedBytes: used,
    ramTotalBytes: total
  }
}

/** "12.4 GB" (one decimal). */
export function formatKinGigabytes(bytes: number): string {
  return `${(bytes / 1024 ** 3).toFixed(1)} GB`
}
