// Kin: one CPU/RAM sample for the status bar. The renderer asks every 2 s while it is visible;
// CPU is the busy share since the previous ask, so nothing runs in between.
import os from 'node:os'
import {
  kinCpuPercent,
  kinRamStats,
  sumKinCpuTimes,
  type KinCpuTimes,
  type KinSystemStats
} from '../../../shared/kin/kin-system-stats'

let previous: KinCpuTimes | null = null

export function sampleKinSystemStats(): KinSystemStats {
  const times = sumKinCpuTimes(os.cpus())
  const cpuPercent = previous ? kinCpuPercent(previous, times) : null
  previous = times
  return { cpuPercent, ...kinRamStats(os.totalmem(), os.freemem()) }
}
