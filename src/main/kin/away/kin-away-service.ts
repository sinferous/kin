// Kin morning card: sees that the user was away for a night or for long, also when the PC slept or
// Kin was closed in that time.
import { powerMonitor, type WebContents } from 'electron'
import {
  KIN_AWAY_CHANNELS,
  nextKinAwayState,
  readKinAwayState,
  type KinAway,
  type KinAwayState
} from '../../../shared/kin/kin-away'
import { readKinJson, writeKinJson } from '../kin-json-file'

const FILE = 'presence.json'
const TICK_MS = 15_000
/** The last sign of the user may be this old in the file. It saves a write on each tick. */
const SAVE_MS = 5 * 60_000

let state: KinAwayState | null = null
let savedSeen = 0
const viewers = new Set<WebContents>()

function keep(next: KinAwayState): void {
  const before = state
  state = next
  const changed = before?.away !== next.away
  if (changed) {
    for (const viewer of viewers) {
      viewer.send(KIN_AWAY_CHANNELS.update, next.away)
    }
  }
  if (changed || next.seen - savedSeen >= SAVE_MS) {
    savedSeen = next.seen
    try {
      writeKinJson(FILE, next)
    } catch (error) {
      console.warn('[kin-away] could not save:', error)
    }
  }
}

function tick(): void {
  const now = Date.now()
  const activeAt = now - powerMonitor.getSystemIdleTime() * 1000
  keep(nextKinAwayState(state ?? readKinAwayState(readKinJson(FILE), now), activeAt, now))
}

/** Call when the app is ready. */
export function startKinAway(): void {
  tick()
  setInterval(tick, TICK_MS)
}

export function loadKinAway(sender: WebContents): KinAway | null {
  if (!viewers.has(sender)) {
    viewers.add(sender)
    sender.once('destroyed', () => viewers.delete(sender))
  }
  return state?.away ?? null
}

/** The user put the card away. */
export function closeKinAway(): void {
  if (state?.away) {
    keep({ ...state, away: null })
  }
}
