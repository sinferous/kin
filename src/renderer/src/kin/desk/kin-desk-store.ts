// Kin: Desk layout state (Today column open or closed, folded Today sections), kept across restarts.
import { create } from 'zustand'

const TODAY_KEY = 'kin.desk.todayOpen'
const FOLDED_KEY = 'kin.desk.folded'

export type KinSectionId = 'calendar' | 'reminders' | 'tasks' | 'media'

function readFolded(): Partial<Record<KinSectionId, boolean>> {
  try {
    const raw = JSON.parse(localStorage.getItem(FOLDED_KEY) ?? '{}') as unknown
    return raw && typeof raw === 'object' ? (raw as Partial<Record<KinSectionId, boolean>>) : {}
  } catch {
    return {}
  }
}

type KinDeskState = {
  todayOpen: boolean
  setTodayOpen: (open: boolean) => void
  folded: Partial<Record<KinSectionId, boolean>>
  toggleFolded: (id: KinSectionId) => void
}

export const useKinDeskStore = create<KinDeskState>((set, get) => ({
  todayOpen: localStorage.getItem(TODAY_KEY) !== 'false',
  setTodayOpen: (open) => {
    localStorage.setItem(TODAY_KEY, String(open))
    set({ todayOpen: open })
  },
  folded: readFolded(),
  toggleFolded: (id) => {
    const folded = { ...get().folded, [id]: !get().folded[id] }
    localStorage.setItem(FOLDED_KEY, JSON.stringify(folded))
    set({ folded })
  }
}))
