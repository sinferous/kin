// Kin notch: turns per-pane agent status into the one line the notch shows.
// Pure (no Electron), so it is tested on its own.

export type KinNotchAgentState = 'working' | 'waiting' | 'done' | 'idle'
export type KinNotchAgent = { state: KinNotchAgentState; text: string }

type Pane = { state: string; at: number }

/** A working or waiting pane with no news for this long is treated as gone (closed, crashed). */
export const STALE_MS = 15 * 60 * 1000

export class KinNotchAgents {
  private readonly panes = new Map<string, Pane>()
  private last = ''

  /** A pane's new state. Returns what the notch should show, or null when that did not change. */
  update(paneKey: string, state: string, now: number): KinNotchAgent | null {
    const was = this.panes.get(paneKey)?.state
    this.panes.set(paneKey, { state, at: now })
    const next = this.summary(now)
    // A turn that ends with nothing else running or waiting shows "finished" once.
    if (next.state === 'idle' && state === 'done' && was === 'working') {
      return this.emit({ state: 'done', text: 'Kin finished' })
    }
    return this.emit(next)
  }

  /** The pane closed or its row was dismissed. */
  drop(paneKey: string, now: number): KinNotchAgent | null {
    if (!this.panes.delete(paneKey)) {
      return null
    }
    return this.emit(this.summary(now))
  }

  /** What shows now: waiting beats working; done and idle panes show nothing. */
  summary(now: number): KinNotchAgent {
    const live = [...this.panes.values()].filter((p) => now - p.at < STALE_MS)
    const waiting = live.filter((p) => p.state === 'waiting' || p.state === 'blocked')
    if (waiting.length === 1) {
      return { state: 'waiting', text: 'Kin is waiting for you' }
    }
    if (waiting.length > 1) {
      return { state: 'waiting', text: `${waiting.length} agents waiting for you` }
    }
    const working = live.filter((p) => p.state === 'working')
    if (working.length === 1) {
      return { state: 'working', text: 'Kin is working' }
    }
    if (working.length > 1) {
      return { state: 'working', text: `${working.length} agents working` }
    }
    return { state: 'idle', text: '' }
  }

  private emit(next: KinNotchAgent): KinNotchAgent | null {
    const key = `${next.state}\u0001${next.text}`
    if (key === this.last) {
      return null
    }
    this.last = key
    return next
  }
}
