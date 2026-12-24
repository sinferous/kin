// Kin morning card: the last long absence, from the main process.
import { useEffect } from 'react'
import { create } from 'zustand'
import type { KinAway } from '../../../../shared/kin/kin-away'

/** Null: there is no card, or the user put it away. */
export const useKinAwayStore = create<{ away: KinAway | null }>(() => ({ away: null }))

/** Once per window (the top bar). */
export function useKinAwayWatch(): void {
  useEffect(() => {
    const api = window.api?.kin?.away
    if (!api) {
      return
    }
    const show = (away: KinAway | null): void => useKinAwayStore.setState({ away })
    const stop = api.onUpdate(show)
    void api.load().then(show, (error: unknown) => {
      console.warn('[kin-away] could not read the absence:', error)
    })
    return stop
  }, [])
}

export function closeKinMorning(): void {
  useKinAwayStore.setState({ away: null })
  void window.api?.kin?.away.close()
}
