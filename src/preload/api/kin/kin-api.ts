import type { KinMediaCommand, KinMediaState } from '../../../shared/kin/kin-media-types'
import type { KinCalendarAction, KinCalendarState } from '../../../shared/kin/kin-calendar-types'
import type { KinReminder, KinReminderChange } from '../../../shared/kin/kin-reminder-types'
import type { KinVideoResult } from '../../../shared/kin/kin-player-types'
import type { KinTvFrame, KinTvTarget } from '../../../shared/kin/kin-tv-types'
import type { KinSystemStats } from '../../../shared/kin/kin-system-stats'

// Kin: renderer API for Kin-only features.
export type KinApi = {
  media: {
    subscribe: () => Promise<KinMediaState>
    unsubscribe: () => Promise<void>
    command: (command: KinMediaCommand) => Promise<void>
    onUpdate: (listener: (state: KinMediaState) => void) => () => void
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
  player: {
    /** YouTube search through a browser profile's session. */
    search: (query: string, partition: string) => Promise<KinVideoResult[]>
  }
  system: {
    /** Whole-PC CPU and RAM use; CPU covers the time since the previous call. */
    sample: () => Promise<KinSystemStats>
  }
  tv: {
    /** Start following the video playing in a Kin Browser tab. */
    watch: () => Promise<void>
    unwatch: () => Promise<void>
    onUpdate: (listener: (target: KinTvTarget | null) => void) => () => void
    /** A JPEG of the followed video, about 12 a second. */
    onFrame: (listener: (frame: KinTvFrame) => void) => () => void
  }
}
