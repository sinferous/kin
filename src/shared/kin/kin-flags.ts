// Kin: switches that keep Kin from talking to upstream Orca services.

/** Never check for, download or install Orca updates: an update would replace Kin with stock Orca. */
export const KIN_UPDATES_DISABLED = true

/** Never send product analytics (PostHog) to Orca. */
export const KIN_TELEMETRY_DISABLED = true
