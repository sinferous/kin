// Kin reminders: the live list from the main process, shared by every view.
import { useEffect, useState } from 'react'
import type { KinReminder, KinReminderChange } from '../../../../shared/kin/kin-reminder-types'
import { useKinDeskStore } from '../desk/kin-desk-store'

let current: KinReminder[] = []
const listeners = new Set<(reminders: KinReminder[]) => void>()
let connected = false

function publish(reminders: KinReminder[]): void {
  current = reminders
  for (const listener of listeners) {
    listener(reminders)
  }
}

function connect(): void {
  const api = window.api?.kin?.reminders
  if (connected || !api) {
    return
  }
  // One connection for the window's lifetime: the list is small and the main process owns it.
  connected = true
  api.onUpdate(publish)
  // A clicked reminder notification opens the Today column.
  api.onReveal(() => useKinDeskStore.getState().setTodayOpen(true))
  void api.list().then(publish)
}

export function useKinReminders(): KinReminder[] {
  const [reminders, setReminders] = useState<KinReminder[]>(current)
  useEffect(() => {
    listeners.add(setReminders)
    connect()
    setReminders(current)
    return () => {
      listeners.delete(setReminders)
    }
  }, [])
  return reminders
}

export function changeKinReminder(change: KinReminderChange): void {
  void window.api?.kin?.reminders.change(change).then(publish)
}
