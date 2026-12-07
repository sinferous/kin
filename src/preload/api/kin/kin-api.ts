import type { KinMediaCommand, KinMediaState } from '../../../shared/kin/kin-media-types'
import type { KinCalendarAction, KinCalendarState } from '../../../shared/kin/kin-calendar-types'
import type { KinReminder, KinReminderChange } from '../../../shared/kin/kin-reminder-types'

// Kin: renderer API for Kin-only features.
export type KinApi = {
  media: {
    subscribe: () => Promise<KinMediaState>
    unsubscribe: () => Promise<void>
    command: (command: KinMediaCommand) => Promise<void>
    onUpdate: (listener: (state: KinMediaState) => void) => () => void
    /** Finds the window showing the playing video and readies it for getDisplayMedia. */
    findVideoWindow: (title: string) => Promise<boolean>
  }
  reminders: {
    list: () => Promise<KinReminder[]>
    change: (change: KinReminderChange) => Promise<KinReminder[]>
    onUpdate: (listener: (reminders: KinReminder[]) => void) => () => void
    /** A reminder notification was clicked: show the reminders. */
    onReveal: (listener: () => void) => () => void
  }
  calendar: {
    state: () => Promise<KinCalendarState>
    action: (action: KinCalendarAction) => Promise<KinCalendarState>
    onUpdate: (listener: (state: KinCalendarState) => void) => () => void
    /** Opens the meeting's video link in the browser. */
    join: (key: string) => Promise<void>
  }
}
