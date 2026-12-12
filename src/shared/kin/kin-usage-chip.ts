// Kin: the status bar usage chip in one easy line, e.g. "Claude  5h ▬ 6% 4h 40m   Week ▬▬▬ 62% 5d".
// Per window: a short label, a small bar, the percent, and the time to reset (dimmed in the UI).
import type {
  ProviderRateLimits,
  RateLimitWindow
} from '../agent-usage/rate-limits/rate-limit-types'
import { formatResetDuration } from '../agent-usage/rate-limits/rate-limit-reset-format'
import {
  getDisplayedUsagePercentage,
  type UsagePercentageDisplay
} from '../agent-usage/display/usage-percentage-display'
import { getProviderDisplayName } from '../agent-usage/display/usage-provider-windows'
import { formatPoolGroupLabel } from '../agent-usage/display/grouped-usage-pool'

/** From here a bar turns amber, so a nearly full limit or a busy PC stands out. */
export const KIN_USAGE_HIGH_PERCENT = 80
/** From here a bar turns amber; under it, green. */
export const KIN_USAGE_MID_PERCENT = 50

export type KinUsageLevel = 'ok' | 'mid' | 'high'

/** Bar colour level: green under 50%, amber 50-79%, red from 80%. */
export function kinUsageLevel(usedPercent: number): KinUsageLevel {
  if (usedPercent >= KIN_USAGE_HIGH_PERCENT) {
    return 'high'
  }
  return usedPercent >= KIN_USAGE_MID_PERCENT ? 'mid' : 'ok'
}

export type KinUsageWindowView = {
  key: string
  /** "5h", "Week", "Month", "Fable"; empty when the provider gives no length. */
  label: string
  /** Used share 0-100 (the bar always shows used). */
  usedPercent: number
  /** The number shown, in the user's Used/Left choice. */
  shownPercent: number
  /** "4h 40m"; empty when unknown. */
  reset: string
}

export type KinUsageGroupView = {
  name: string
  /** Every window at 0% used: show only "Name 0%". */
  idle: boolean
  windows: KinUsageWindowView[]
}

type GroupInput = {
  name: string
  windows: { key: string; label: string; w: RateLimitWindow }[]
}

/** "5h", "Week", "Month"; other lengths as hours or days; empty when unknown. */
export function kinUsageWindowLabel(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return ''
  }
  if (minutes === 10_080) {
    return 'Week'
  }
  if (minutes >= 40_320 && minutes <= 44_640) {
    return 'Month'
  }
  if (minutes % 1440 === 0) {
    return `${minutes / 1440}d`
  }
  if (minutes % 60 === 0) {
    return `${minutes / 60}h`
  }
  return `${minutes}m`
}

function clamp(value: number): number {
  return Math.min(100, Math.max(0, value))
}

/** The windows Kin shows for a provider, or null to keep the regular chip. */
function kinUsageGroupInputs(p: ProviderRateLimits): GroupInput[] | null {
  const timed = [
    p.session
      ? {
          key: 'session',
          label: kinUsageWindowLabel(p.session.windowMinutes),
          w: p.session
        }
      : null,
    p.weekly
      ? {
          key: 'weekly',
          label: kinUsageWindowLabel(p.weekly.windowMinutes),
          w: p.weekly
        }
      : null,
    p.fableWeekly ? { key: 'fableWeekly', label: 'Fable', w: p.fableWeekly } : null
  ].filter((entry) => entry !== null)
  if (timed.length > 0) {
    return [{ name: getProviderDisplayName(p.provider), windows: timed }]
  }
  const pools = p.buckets ?? []
  if (pools.length === 0 || pools.some((bucket) => !bucket.group)) {
    return null
  }
  const groups = new Map<string, GroupInput>()
  for (const [index, bucket] of pools.entries()) {
    const name = bucket.group!
    const group = groups.get(name) ?? { name, windows: [] }
    group.windows.push({
      key: `${bucket.windowMinutes}:${index}`,
      label: kinUsageWindowLabel(bucket.windowMinutes),
      w: bucket
    })
    groups.set(name, group)
  }
  for (const group of groups.values()) {
    // Shortest window first; unknown lengths last.
    group.windows.sort((a, b) => (a.w.windowMinutes || Infinity) - (b.w.windowMinutes || Infinity))
  }
  return [...groups.values()].map((group) => ({
    ...group,
    name: formatPoolGroupLabel(group.name, pools)
  }))
}

export function buildKinUsageGroups(
  p: ProviderRateLimits,
  display: UsagePercentageDisplay,
  now: number
): KinUsageGroupView[] | null {
  const inputs = kinUsageGroupInputs(p)
  if (!inputs) {
    return null
  }
  return inputs.map((group) => {
    const windows = group.windows.map(({ key, label, w }) => ({
      key,
      label,
      usedPercent: clamp(w.usedPercent),
      shownPercent: getDisplayedUsagePercentage(w.usedPercent, display),
      reset: w.resetsAt != null ? formatResetDuration(w.resetsAt - now) : ''
    }))
    return {
      name: group.name,
      idle: windows.every((w) => Math.round(w.usedPercent) === 0),
      windows
    }
  })
}

/** Reset times the chip shows, so its countdown clock can wake for them. */
export function kinUsageResetTimes(p: ProviderRateLimits): (number | null | undefined)[] {
  return (
    kinUsageGroupInputs(p)?.flatMap((group) => group.windows.map((entry) => entry.w.resetsAt)) ?? []
  )
}

/** Hover text: one line per window, e.g. "Claude 5h: 6% used, resets in 4h 40m". */
export function kinUsageTitle(
  groups: KinUsageGroupView[],
  display: UsagePercentageDisplay
): string {
  const word = display === 'remaining' ? 'left' : 'used'
  return groups
    .flatMap((group) =>
      group.windows.map((w) => {
        const head = [group.name, w.label].filter(Boolean).join(' ')
        const reset = w.reset ? `, resets in ${w.reset}` : ''
        return `${head}: ${w.shownPercent}% ${word}${reset}`
      })
    )
    .join('\n')
}
