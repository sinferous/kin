// Kin review tray: connects the list to Iris's checks and to the state of the chats.
import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { useKinReviewStore } from './kin-review-store'

/** Once per window (the top bar). */
export function useKinReviewWatch(): void {
  useEffect(() => {
    const { refresh } = useKinReviewStore.getState()
    let live = true
    let pushed = false
    const stopUpdates = window.api.kin.review.onUpdate((checks) => {
      pushed = true
      useKinReviewStore.setState({ checks })
      refresh()
    })
    void window.api.kin.review.list().then((checks) => {
      if (live && !pushed) {
        useKinReviewStore.setState({ checks })
        refresh()
      }
    })
    const stopStore = useAppStore.subscribe((state, before) => {
      if (state.agentStatusByPaneKey !== before.agentStatusByPaneKey) {
        refresh()
      }
    })
    return () => {
      live = false
      stopUpdates()
      stopStore()
    }
  }, [])
}
