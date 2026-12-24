// Kin night queue: runs once per window (the top bar).
import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { tickKinNight } from './kin-night-engine'
import { loadKinNightStore, useKinNightStore } from './kin-night-store'

/** A hidden window gets fewer ticks. The queue only goes on a little later then. */
const TICK_MS = 15_000

export function useKinNightWatch(): void {
  useEffect(() => {
    const tick = (): void => void tickKinNight()
    void loadKinNightStore().then(tick, (error: unknown) => {
      console.warn('[kin-night] could not read the queue:', error)
    })
    const timer = setInterval(tick, TICK_MS)
    const stopChats = useAppStore.subscribe((state, before) => {
      if (state.agentStatusByPaneKey !== before.agentStatusByPaneKey) {
        tick()
      }
    })
    // The Start button and a task that just ended.
    const stopNight = useKinNightStore.subscribe((state, before) => {
      if (state.night !== before.night) {
        tick()
      }
    })
    return () => {
      clearInterval(timer)
      stopChats()
      stopNight()
    }
  }, [])
}
