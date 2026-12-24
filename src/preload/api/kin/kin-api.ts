import type { KinMediaCommand, KinMediaState } from '../../../shared/kin/kin-media-types'
import type {
  KinCalendarAction,
  KinCalendarState,
  KinEventChange,
  KinEventResult
} from '../../../shared/kin/kin-calendar-types'
import type { KinReminder, KinReminderChange } from '../../../shared/kin/kin-reminder-types'
import type {
  KinTaskChange,
  KinTaskResult,
  KinTasksState
} from '../../../shared/kin/kin-task-types'
import type { KinVideoResult } from '../../../shared/kin/kin-player-types'
import type { KinTvFrame, KinTvTarget } from '../../../shared/kin/kin-tv-types'
import type {
  KinVoiceAction,
  KinVoiceSettings,
  KinVoiceState,
  KinVoiceStatus
} from '../../../shared/kin/kin-voice-types'
import type { KinPiperSound, KinPiperState } from '../../../shared/kin/kin-piper-types'
import type { KinReviewCheck } from '../../../shared/kin/kin-review'
import type { KinNight, KinNightRam } from '../../../shared/kin/kin-night-queue'
import type { KinAway } from '../../../shared/kin/kin-away'
import type { KinUpdateFolderChoice, KinUpdateState } from '../../../shared/kin/kin-update-types'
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
    /** Opens the event's page in Google Calendar. */
    openWeb: (key: string) => Promise<void>
    /** Adds, changes or deletes one event. The update comes before the answer. */
    change: (change: KinEventChange) => Promise<KinEventResult>
  }
  tasks: {
    state: () => Promise<KinTasksState>
    onUpdate: (listener: (state: KinTasksState) => void) => () => void
    /** Reads the tasks from Google again. */
    refresh: () => Promise<void>
    /** Adds, changes, ticks or deletes one task. */
    change: (change: KinTaskChange) => Promise<KinTaskResult>
    /** Opens the page in Google Cloud Console that turns the Tasks API on. */
    openApiPage: () => Promise<void>
  }
  player: {
    /** YouTube search through a browser profile's session. */
    search: (query: string, partition: string) => Promise<KinVideoResult[]>
  }
  system: {
    /** Whole-PC CPU and RAM use; CPU covers the time since the previous call. */
    sample: () => Promise<KinSystemStats>
  }
  voice: {
    settings: () => Promise<KinVoiceStatus>
    change: (change: Partial<KinVoiceSettings>) => Promise<KinVoiceStatus>
    /** Asks for a folder of notes whose names the dictionary learns. */
    pickFolder: () => Promise<KinVoiceStatus>
    /** What the notch shows. */
    publish: (state: KinVoiceState) => void
    /** Kin speaks: the page is not slowed down meanwhile. */
    talking: (on: boolean) => void
    piper: () => Promise<KinPiperState>
    /** Downloads the Piper voice; ends when it is ready or failed. */
    installPiper: () => Promise<KinPiperState>
    /** The sound of one sentence; null when Piper cannot make it. */
    piperSay: (sentence: string) => Promise<KinPiperSound | null>
    onAction: (listener: (action: KinVoiceAction) => void) => () => void
  }
  review: {
    /** The designs and videos that Iris checked. */
    list: () => Promise<KinReviewCheck[]>
    onUpdate: (listener: (checks: KinReviewCheck[]) => void) => () => void
  }
  night: {
    /** The night queue as the last window left it. */
    load: () => Promise<KinNight>
    /** Writes the queue, and keeps the PC awake while it runs. */
    save: (night: KinNight) => Promise<void>
    /** Null when the free memory says nothing on this device. */
    ram: () => Promise<KinNightRam | null>
  }
  away: {
    /** The long absence that the morning card is about; null when there is no card. */
    load: () => Promise<KinAway | null>
    /** The user put the card away. */
    close: () => Promise<void>
    onUpdate: (listener: (away: KinAway | null) => void) => () => void
  }
  update: {
    state: () => Promise<KinUpdateState>
    onUpdate: (listener: (state: KinUpdateState) => void) => () => void
    /** Copies and checks the new installer. True: the next `app.restart()` starts it. */
    prepare: () => Promise<boolean>
    /** The restart did not happen: Kin stays open and shows the reason. */
    cancel: (reason: string) => Promise<void>
    /** Where Kin looks for new installers. */
    folder: (choice: KinUpdateFolderChoice) => Promise<void>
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
