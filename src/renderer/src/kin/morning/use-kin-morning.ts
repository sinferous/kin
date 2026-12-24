// Kin morning card: brings the night queue, the chats and the day together.
import { useMemo } from 'react'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import type { KinAway } from '../../../../shared/kin/kin-away'
import {
  buildKinMorning,
  type KinMorning,
  type KinMorningChat
} from '../../../../shared/kin/kin-morning'
import { useKinInboxStore } from '../inbox/kin-inbox-store'
import { isKinChatQuiet, kinChatNameOf } from '../inbox/use-kin-inbox'
import { findKinNightChat } from '../night/kin-night-engine'
import { useKinNightStore } from '../night/kin-night-store'
import { useKinAwayStore } from './kin-away-store'

function chatsOf(state: AppState): KinMorningChat[] {
  return [...state.agentStatusByPaneKey]
    .filter(([, entry]) => !entry.orchestration?.parentPaneKey && !isKinChatQuiet(entry))
    .map(([key, entry]) => ({
      key,
      name: kinChatNameOf(state, key) ?? '',
      done: entry.state === 'done',
      at: entry.stateStartedAt
    }))
}

/** Null when there is no card to show. */
export function useKinMorning(): (KinMorning & { away: KinAway }) | null {
  const away = useKinAwayStore((s) => s.away)
  const night = useKinNightStore((s) => s.night)
  const waiting = useKinInboxStore((s) => s.rows)
  // Without a card, a change in a chat does not draw the column again.
  const statuses = useAppStore((s) => (away ? s.agentStatusByPaneKey : null))
  return useMemo(() => {
    if (!away || !statuses) {
      return null
    }
    const state = useAppStore.getState()
    const morning = buildKinMorning({
      away,
      night,
      waiting,
      chats: chatsOf(state),
      chatOf: (task) => findKinNightChat(state, task)
    })
    return { ...morning, away }
  }, [away, night, waiting, statuses])
}
