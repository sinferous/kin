// Kin morning card: finds out that the user was away for a night or for long. Shared by main,
// preload and the page.

export const KIN_AWAY_CHANNELS = {
  load: 'kin:away:load',
  update: 'kin:away:update',
  /** The user put the card away. */
  close: 'kin:away:close'
} as const

export type KinAway = {
  /** The last sign of the user before, and the first one after. */
  from: number
  to: number
  /** When the user came back the time before; 0 when never. Its card had everything until then. */
  before: number
}

export type KinAwayState = {
  /** The last sign of the user at this PC while Kin ran. */
  seen: number
  /** The absence that the card is about; null when there is no card. */
  away: KinAway | null
  /** When the user came back the last time. */
  back: number
}

/** Shorter is a meal or a meeting. */
export const KIN_AWAY_MS = 4 * 60 * 60_000
/** An old card says nothing about the day any more. */
const CARD_MS = 10 * 60 * 60_000

export function readKinAwayState(value: unknown, now: number): KinAwayState {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<KinAwayState>
  const time = (at: unknown): number | null =>
    typeof at === 'number' && at > 0 && at <= now ? at : null
  const from = time(raw.away?.from)
  const to = time(raw.away?.to)
  return {
    seen: time(raw.seen) ?? now,
    away: from && to ? { from, to, before: time(raw.away?.before) ?? 0 } : null,
    back: time(raw.back) ?? 0
  }
}

/** `activeAt`: the last key or mouse move on this PC. */
export function nextKinAwayState(state: KinAwayState, activeAt: number, now: number): KinAwayState {
  if (activeAt - state.seen >= KIN_AWAY_MS) {
    return {
      seen: activeAt,
      away: { from: state.seen, to: activeAt, before: state.back },
      back: activeAt
    }
  }
  const away = state.away && now - state.away.to < CARD_MS ? state.away : null
  const seen = Math.max(state.seen, activeAt)
  return seen === state.seen && away === state.away ? state : { ...state, seen, away }
}
