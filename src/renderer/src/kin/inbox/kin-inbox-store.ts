// Kin inbox: the open panel, its rows, and the rows that the user put away.
import { create } from 'zustand'
import type { KinInboxRow } from '../../../../shared/kin/kin-inbox-rows'

const DISMISSED_KEY = 'kin.inbox.dismissed'
const MAX_DISMISSED = 200

export type KinInboxTab = 'waiting' | 'review' | 'night'

function readDismissed(): ReadonlySet<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as unknown
    return new Set(Array.isArray(raw) ? raw.filter((id) => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

type KinInboxState = {
  open: boolean
  tab: KinInboxTab
  rows: KinInboxRow[]
  /** The one row that shows its message and its buttons. */
  expanded: string | null
  dismissed: ReadonlySet<string>
  show: (tab?: KinInboxTab) => void
  close: () => void
  setTab: (tab: KinInboxTab) => void
  expand: (id: string | null) => void
  dismiss: (id: string) => void
}

export const useKinInboxStore = create<KinInboxState>((set, get) => ({
  open: false,
  tab: 'waiting',
  rows: [],
  expanded: null,
  dismissed: readDismissed(),
  show: (tab = 'waiting') => set({ open: true, tab, expanded: get().rows[0]?.id ?? null }),
  close: () => set({ open: false }),
  setTab: (tab) => set({ tab }),
  expand: (expanded) => set({ expanded }),
  dismiss: (id) => {
    const dismissed = [...get().dismissed, id].slice(-MAX_DISMISSED)
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(dismissed))
    // No other row opens by itself: a second click must not land on its button.
    set({
      dismissed: new Set(dismissed),
      rows: get().rows.filter((row) => row.id !== id),
      expanded: null
    })
  }
}))
