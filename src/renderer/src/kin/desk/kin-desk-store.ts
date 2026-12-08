// Kin: Desk layout state (Today column open or closed), kept across restarts.
import { create } from 'zustand'

const TODAY_KEY = 'kin.desk.todayOpen'

type KinDeskState = {
  todayOpen: boolean
  setTodayOpen: (open: boolean) => void
}

export const useKinDeskStore = create<KinDeskState>((set) => ({
  todayOpen: localStorage.getItem(TODAY_KEY) !== 'false',
  setTodayOpen: (open) => {
    localStorage.setItem(TODAY_KEY, String(open))
    set({ todayOpen: open })
  }
}))
