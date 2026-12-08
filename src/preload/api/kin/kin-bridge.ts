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
  type KinCalendarState
} from '../../../shared/kin/kin-calendar-types'
import { KIN_PLAYER_CHANNELS, type KinVideoResult } from '../../../shared/kin/kin-player-types'
import {
  KIN_TV_CHANNELS,
  type KinTvFrame,
  type KinTvTarget
} from '../../../shared/kin/kin-tv-types'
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
    join: (key: string): Promise<void> => ipcRenderer.invoke(KIN_CALENDAR_CHANNELS.join, key)
  },
  player: {
    search: (query: string, partition: string): Promise<KinVideoResult[]> =>
      ipcRenderer.invoke(KIN_PLAYER_CHANNELS.search, query, partition)
  },
  system: {
    sample: (): Promise<KinSystemStats> => ipcRenderer.invoke(KIN_SYSTEM_CHANNELS.sample)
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
