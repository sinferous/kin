// Kin: the status bar usage chip as "Claude  5h ▬ 6% 4h 40m   Week ▬▬▬ 62% 5d".
// Labels and reset times are dimmed so the eye lands on the bars and numbers; hover spells it out.
import React from 'react'
import type { ProviderRateLimits } from '../../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { UsagePercentageDisplay } from '../../../../shared/agent-usage/display/usage-percentage-display'
import {
  KIN_USAGE_HIGH_PERCENT,
  kinUsageTitle,
  type KinUsageGroupView
} from '../../../../shared/kin/kin-usage-chip'
import { ProviderIcon } from '@/components/status-bar/usage/provider-usage-panel'
import { UsageBar } from '@/components/status-bar/usage/usage-meter'
import { cn } from '@/lib/class-names'

export function KinUsageChip({
  p,
  groups,
  display,
  title
}: {
  p: ProviderRateLimits
  groups: KinUsageGroupView[]
  display: UsagePercentageDisplay
  /** Extra hover lines (e.g. the remote host). */
  title?: string
}): React.JSX.Element {
  const hover = [kinUsageTitle(groups, display), title].filter(Boolean).join('\n')
  return (
    <span className="kin-usage-chip" title={hover || undefined}>
      <ProviderIcon provider={p.provider} size={12} />
      {groups.map((group, groupIndex) => (
        <span key={group.name} className="kin-usage-group">
          {groupIndex > 0 ? <span aria-hidden="true" className="kin-usage-sep" /> : null}
          <span className="kin-usage-name">{group.name}</span>
          {group.idle ? (
            <span className="kin-usage-pct">{`${group.windows[0]?.shownPercent ?? 0}%`}</span>
          ) : (
            group.windows.map((w) => (
              <span key={w.key} className="kin-usage-window">
                {w.label ? <span className="kin-usage-label">{w.label}</span> : null}
                <UsageBar
                  usedPercent={w.usedPercent}
                  display="used"
                  className={cn(
                    'kin-usage-bar',
                    w.usedPercent >= KIN_USAGE_HIGH_PERCENT && 'is-high'
                  )}
                  trackClassName="kin-usage-track"
                />
                <span className="kin-usage-pct">{`${w.shownPercent}%`}</span>
                {w.reset ? <span className="kin-usage-reset">{w.reset}</span> : null}
              </span>
            ))
          )}
        </span>
      ))}
    </span>
  )
}
