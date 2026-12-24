import { ipcRenderer, type IpcRendererEvent } from 'electron'
import {
  KIN_MEDIA_CHANNELS,
  type KinMediaCommand,
  type KinMediaState
} from '../../../shared/kin/kin-media-types'
import {
  KIN_REMINDER_CHANNELS,
  type KinReminder,
  type KinReminderChange
} from '../../../shared/kin/kin-reminder-types'
import {
  KIN_CALENDAR_CHANNELS,
  type KinCalendarAction,
  type KinCalendarState,
  type KinEventChange,
  type KinEventResult
} from '../../../shared/kin/kin-calendar-types'
import {
  KIN_TASK_CHANNELS,
  type KinTaskChange,
  type KinTaskResult,
  type KinTasksState
} from '../../../shared/kin/kin-task-types'
import { KIN_PLAYER_CHANNELS, type KinVideoResult } from '../../../shared/kin/kin-player-types'
import {
  KIN_TV_CHANNELS,
  type KinTvFrame,
  type KinTvTarget
} from '../../../shared/kin/kin-tv-types'
import {
  KIN_VOICE_CHANNELS,
  type KinVoiceAction,
  type KinVoiceSettings,
  type KinVoiceState,
  type KinVoiceStatus
} from '../../../shared/kin/kin-voice-types'
import {
  KIN_PIPER_CHANNELS,
  type KinPiperSound,
  type KinPiperState
} from '../../../shared/kin/kin-piper-types'
import { KIN_REVIEW_CHANNELS, type KinReviewCheck } from '../../../shared/kin/kin-review'
import {
  KIN_NIGHT_CHANNELS,
  type KinNight,
  type KinNightRam
} from '../../../shared/kin/kin-night-queue'
import { KIN_AWAY_CHANNELS, type KinAway } from '../../../shared/kin/kin-away'
import {
  KIN_UPDATE_CHANNELS,
  type KinUpdateFolderChoice,
  type KinUpdateState
} from '../../../shared/kin/kin-update-types'
import { KIN_SYSTEM_CHANNELS, type KinSystemStats } from '../../../shared/kin/kin-system-stats'
import type { PreloadApi } from '../../api-types'

export const kinApi = {
  media: {
    subscribe: (): Promise<KinMediaState> => ipcRenderer.invoke(KIN_MEDIA_CHANNELS.subscribe),
    unsubscribe: (): Promise<void> => ipcRenderer.invoke(KIN_MEDIA_CHANNELS.unsubscribe),
    command: (command: KinMediaCommand): Promise<void> =>
      ipcRenderer.invoke(KIN_MEDIA_CHANNELS.command, command),
    onUpdate: (listener: (state: KinMediaState) => void): (() => void) => {
      const handler = (_event: IpcRendererEvent, state: KinMediaState): void => listener(state)
      ipcRenderer.on(KIN_MEDIA_CHANNELS.update, handler)
      return () => {
        ipcRenderer.removeListener(KIN_MEDIA_CHANNELS.update, handler)
      }
    }
  },
  reminders: {
    list: (): Promise<KinReminder[]> => ipcRenderer.invoke(KIN_REMINDER_CHANNELS.list),
    change: (change: KinReminderChange): Promise<KinReminder[]> =>
      ipcRenderer.invoke(KIN_REMINDER_CHANNELS.change, change),
    onUpdate: (listener: (reminders: KinReminder[]) => void): (() => void) => {
      const handler = (_event: IpcRendererEvent, reminders: KinReminder[]): void =>
        listener(reminders)
      ipcRenderer.on(KIN_REMINDER_CHANNELS.update, handler)
      return () => {
        ipcRenderer.removeListener(KIN_REMINDER_CHANNELS.update, handler)
      }
    },
    onReveal: (listener: () => void): (() => void) => {
      const handler = (): void => listener()
      ipcRenderer.on(KIN_REMINDER_CHANNELS.reveal, handler)
      return () => {
        ipcRenderer.removeListener(KIN_REMINDER_CHANNELS.reveal, handler)
      }
    }
  },
  calendar: {
    state: (): Promise<KinCalendarState> => ipcRenderer.invoke(KIN_CALENDAR_CHANNELS.state),
    action: (action: KinCalendarAction): Promise<KinCalendarState> =>
      ipcRenderer.invoke(KIN_CALENDAR_CHANNELS.action, action),
    onUpdate: (listener: (state: KinCalendarState) => void): (() => void) => {
      const handler = (_event: IpcRendererEvent, state: KinCalendarState): void => listener(state)
      ipcRenderer.on(KIN_CALENDAR_CHANNELS.update, handler)
      return () => {
        ipcRenderer.removeListener(KIN_CALENDAR_CHANNELS.update, handler)
      }
    },
    join: (key: string): Promise<void> => ipcRenderer.invoke(KIN_CALENDAR_CHANNELS.join, key),
    openWeb: (key: string): Promise<void> => ipcRenderer.invoke(KIN_CALENDAR_CHANNELS.openWeb, key),
    change: (change: KinEventChange): Promise<KinEventResult> =>
      ipcRenderer.invoke(KIN_CALENDAR_CHANNELS.change, change)
  },
  tasks: {
    state: (): Promise<KinTasksState> => ipcRenderer.invoke(KIN_TASK_CHANNELS.state),
    onUpdate: (listener: (state: KinTasksState) => void): (() => void) => {
      const handler = (_event: IpcRendererEvent, state: KinTasksState): void => listener(state)
      ipcRenderer.on(KIN_TASK_CHANNELS.update, handler)
      return () => {
        ipcRenderer.removeListener(KIN_TASK_CHANNELS.update, handler)
      }
    },
    refresh: (): Promise<void> => ipcRenderer.invoke(KIN_TASK_CHANNELS.refresh),
    change: (change: KinTaskChange): Promise<KinTaskResult> =>
      ipcRenderer.invoke(KIN_TASK_CHANNELS.change, change),
    openApiPage: (): Promise<void> => ipcRenderer.invoke(KIN_TASK_CHANNELS.openApiPage)
  },
  player: {
    search: (query: string, partition: string): Promise<KinVideoResult[]> =>
      ipcRenderer.invoke(KIN_PLAYER_CHANNELS.search, query, partition)
  },
  system: {
    sample: (): Promise<KinSystemStats> => ipcRenderer.invoke(KIN_SYSTEM_CHANNELS.sample)
  },
  voice: {
    settings: (): Promise<KinVoiceStatus> => ipcRenderer.invoke(KIN_VOICE_CHANNELS.settings),
    change: (change: Partial<KinVoiceSettings>): Promise<KinVoiceStatus> =>
      ipcRenderer.invoke(KIN_VOICE_CHANNELS.change, change),
    pickFolder: (): Promise<KinVoiceStatus> => ipcRenderer.invoke(KIN_VOICE_CHANNELS.pickFolder),
    publish: (state: KinVoiceState): void => ipcRenderer.send(KIN_VOICE_CHANNELS.state, state),
    talking: (on: boolean): void => ipcRenderer.send(KIN_VOICE_CHANNELS.talking, on),
    piper: (): Promise<KinPiperState> => ipcRenderer.invoke(KIN_PIPER_CHANNELS.state),
    installPiper: (): Promise<KinPiperState> => ipcRenderer.invoke(KIN_PIPER_CHANNELS.install),
    piperSay: (sentence: string): Promise<KinPiperSound | null> =>
      ipcRenderer.invoke(KIN_PIPER_CHANNELS.say, sentence),
    onAction: (listener: (action: KinVoiceAction) => void): (() => void) => {
      const handler = (_event: IpcRendererEvent, action: KinVoiceAction): void => listener(action)
      ipcRenderer.on(KIN_VOICE_CHANNELS.action, handler)
      return () => {
        ipcRenderer.removeListener(KIN_VOICE_CHANNELS.action, handler)
      }
    }
  },
  review: {
    list: (): Promise<KinReviewCheck[]> => ipcRenderer.invoke(KIN_REVIEW_CHANNELS.list),
    onUpdate: (listener: (checks: KinReviewCheck[]) => void): (() => void) => {
      const handler = (_event: IpcRendererEvent, checks: KinReviewCheck[]): void => listener(checks)
      ipcRenderer.on(KIN_REVIEW_CHANNELS.update, handler)
      return () => {
        ipcRenderer.removeListener(KIN_REVIEW_CHANNELS.update, handler)
      }
    }
  },
  night: {
    load: (): Promise<KinNight> => ipcRenderer.invoke(KIN_NIGHT_CHANNELS.load),
    save: (night: KinNight): Promise<void> => ipcRenderer.invoke(KIN_NIGHT_CHANNELS.save, night),
    ram: (): Promise<KinNightRam | null> => ipcRenderer.invoke(KIN_NIGHT_CHANNELS.ram)
  },
  away: {
    load: (): Promise<KinAway | null> => ipcRenderer.invoke(KIN_AWAY_CHANNELS.load),
    close: (): Promise<void> => ipcRenderer.invoke(KIN_AWAY_CHANNELS.close),
    onUpdate: (listener: (away: KinAway | null) => void): (() => void) => {
      const handler = (_event: IpcRendererEvent, away: KinAway | null): void => listener(away)
      ipcRenderer.on(KIN_AWAY_CHANNELS.update, handler)
      return () => ipcRenderer.removeListener(KIN_AWAY_CHANNELS.update, handler)
    }
  },
  update: {
    state: (): Promise<KinUpdateState> => ipcRenderer.invoke(KIN_UPDATE_CHANNELS.state),
    onUpdate: (listener: (state: KinUpdateState) => void): (() => void) => {
      const handler = (_event: IpcRendererEvent, state: KinUpdateState): void => listener(state)
      ipcRenderer.on(KIN_UPDATE_CHANNELS.update, handler)
      return () => ipcRenderer.removeListener(KIN_UPDATE_CHANNELS.update, handler)
    },
    prepare: (): Promise<boolean> => ipcRenderer.invoke(KIN_UPDATE_CHANNELS.prepare),
    cancel: (reason: string): Promise<void> =>
      ipcRenderer.invoke(KIN_UPDATE_CHANNELS.cancel, reason),
    folder: (choice: KinUpdateFolderChoice): Promise<void> =>
      ipcRenderer.invoke(KIN_UPDATE_CHANNELS.folder, choice)
  },
  tv: {
    watch: (): Promise<void> => ipcRenderer.invoke(KIN_TV_CHANNELS.watch),
    unwatch: (): Promise<void> => ipcRenderer.invoke(KIN_TV_CHANNELS.unwatch),
    onUpdate: (listener: (target: KinTvTarget | null) => void): (() => void) => {
      const handler = (_event: IpcRendererEvent, target: KinTvTarget | null): void =>
        listener(target)
      ipcRenderer.on(KIN_TV_CHANNELS.update, handler)
      return () => {
        ipcRenderer.removeListener(KIN_TV_CHANNELS.update, handler)
      }
    },
    onFrame: (listener: (frame: KinTvFrame) => void): (() => void) => {
      const handler = (_event: IpcRendererEvent, frame: KinTvFrame): void => listener(frame)
      ipcRenderer.on(KIN_TV_CHANNELS.frame, handler)
      return () => {
        ipcRenderer.removeListener(KIN_TV_CHANNELS.frame, handler)
      }
    }
  }
} satisfies PreloadApi['kin']
