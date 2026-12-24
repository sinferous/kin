// Kin: IPC for Kin-only features. Called once from register-core-handlers.ts.
import { app, ipcMain } from 'electron'
import { KIN_MEDIA_CHANNELS, type KinMediaCommand } from '../../shared/kin/kin-media-types'
import {
  runKinMediaCommand,
  subscribeKinMedia,
  unsubscribeKinMedia
} from './media/kin-media-service'
import { KIN_REMINDER_CHANNELS, type KinReminderChange } from '../../shared/kin/kin-reminder-types'
import {
  applyKinReminderChange,
  listKinReminders,
  startKinReminders
} from './reminders/kin-reminder-service'
import { KIN_CALENDAR_CHANNELS, type KinCalendarAction } from '../../shared/kin/kin-calendar-types'
import {
  changeKinEvent,
  getKinCalendarState,
  joinKinMeeting,
  openKinEventPage,
  runKinCalendarAction,
  startKinCalendar
} from './calendar/kin-calendar-service'
import { startKinGoogleSession } from './google/kin-google-session'
import { KIN_TASK_CHANNELS } from '../../shared/kin/kin-task-types'
import {
  changeKinTask,
  getKinTasks,
  openKinTasksApiPage,
  refreshKinTasks,
  startKinTasks
} from './tasks/kin-tasks-service'
import { KIN_PLAYER_CHANNELS } from '../../shared/kin/kin-player-types'
import { searchKinVideos } from './player/kin-youtube-search'
import { KIN_TV_CHANNELS } from '../../shared/kin/kin-tv-types'
import { unwatchKinTv, watchKinTv } from './player/kin-tv-mirror'
import { KIN_SYSTEM_CHANNELS } from '../../shared/kin/kin-system-stats'
import { sampleKinSystemStats } from './system/kin-system-stats-service'
import { KIN_REVIEW_CHANNELS } from '../../shared/kin/kin-review'
import { listKinReviewChecks } from './review/kin-review-service'
import { KIN_NIGHT_CHANNELS } from '../../shared/kin/kin-night-queue'
import { kinNightRam, loadKinNight, saveKinNight } from './night/kin-night-service'
import { KIN_AWAY_CHANNELS } from '../../shared/kin/kin-away'
import { closeKinAway, loadKinAway, startKinAway } from './away/kin-away-service'
import { silenceKinTestRun } from './kin-test-run'
import { startKinNotch } from './notch/kin-notch-service'
import { KIN_UPDATE_CHANNELS, type KinUpdateFolderChoice } from '../../shared/kin/kin-update-types'
import {
  cancelKinUpdate,
  chooseKinUpdateFolder,
  getKinUpdate,
  prepareKinUpdate,
  startKinUpdates
} from './update/kin-update-service'
import { KIN_PIPER_CHANNELS } from '../../shared/kin/kin-piper-types'
import { getKinPiperState, installKinPiperVoice, sayWithKinPiper } from './voice/kin-piper-service'
import { KIN_VOICE_CHANNELS } from '../../shared/kin/kin-voice-types'
import {
  changeKinVoice,
  getKinVoiceStatus,
  onKinVoiceState,
  onKinVoiceTalking,
  pickKinVoiceFolder,
  startKinVoice
} from './voice/kin-voice-service'

export function registerKinHandlers(): void {
  silenceKinTestRun()
  ipcMain.handle(KIN_PLAYER_CHANNELS.search, (_event, query: unknown, partition: unknown) =>
    searchKinVideos(query, partition)
  )
  ipcMain.handle(KIN_SYSTEM_CHANNELS.sample, () => sampleKinSystemStats())
  ipcMain.handle(KIN_TV_CHANNELS.watch, (event) => watchKinTv(event.sender))
  ipcMain.handle(KIN_TV_CHANNELS.unwatch, (event) => unwatchKinTv(event.sender.id))
  ipcMain.handle(KIN_MEDIA_CHANNELS.subscribe, (event) => subscribeKinMedia(event.sender))
  ipcMain.handle(KIN_MEDIA_CHANNELS.unsubscribe, (event) => unsubscribeKinMedia(event.sender))
  ipcMain.handle(KIN_MEDIA_CHANNELS.command, (_event, command: KinMediaCommand) =>
    runKinMediaCommand(command)
  )
  ipcMain.handle(KIN_REMINDER_CHANNELS.list, (event) => listKinReminders(event.sender))
  ipcMain.handle(KIN_REMINDER_CHANNELS.change, (_event, change: KinReminderChange) =>
    applyKinReminderChange(change)
  )
  ipcMain.handle(KIN_CALENDAR_CHANNELS.state, (event) => getKinCalendarState(event.sender))
  ipcMain.handle(KIN_CALENDAR_CHANNELS.action, (_event, action: KinCalendarAction) =>
    runKinCalendarAction(action)
  )
  ipcMain.handle(KIN_CALENDAR_CHANNELS.join, (_event, key: string) => joinKinMeeting(String(key)))
  ipcMain.handle(KIN_CALENDAR_CHANNELS.openWeb, (_event, key: unknown) =>
    openKinEventPage(String(key))
  )
  ipcMain.handle(KIN_CALENDAR_CHANNELS.change, (_event, change: unknown) => changeKinEvent(change))
  ipcMain.handle(KIN_TASK_CHANNELS.state, (event) => getKinTasks(event.sender))
  ipcMain.handle(KIN_TASK_CHANNELS.refresh, () => refreshKinTasks())
  ipcMain.handle(KIN_TASK_CHANNELS.change, (_event, change: unknown) => changeKinTask(change))
  ipcMain.handle(KIN_TASK_CHANNELS.openApiPage, () => openKinTasksApiPage())
  ipcMain.handle(KIN_REVIEW_CHANNELS.list, (event) => listKinReviewChecks(event.sender))
  ipcMain.handle(KIN_NIGHT_CHANNELS.load, () => loadKinNight())
  ipcMain.handle(KIN_NIGHT_CHANNELS.save, (_event, night: unknown) => saveKinNight(night))
  ipcMain.handle(KIN_NIGHT_CHANNELS.ram, () => kinNightRam())
  ipcMain.handle(KIN_AWAY_CHANNELS.load, (event) => loadKinAway(event.sender))
  ipcMain.handle(KIN_AWAY_CHANNELS.close, () => closeKinAway())
  ipcMain.handle(KIN_UPDATE_CHANNELS.state, (event) => getKinUpdate(event.sender))
  ipcMain.handle(KIN_UPDATE_CHANNELS.prepare, () => prepareKinUpdate())
  ipcMain.handle(KIN_UPDATE_CHANNELS.cancel, (_event, reason: unknown) =>
    cancelKinUpdate(String(reason))
  )
  ipcMain.handle(KIN_UPDATE_CHANNELS.folder, (_event, choice: KinUpdateFolderChoice) =>
    chooseKinUpdateFolder(choice)
  )
  ipcMain.handle(KIN_VOICE_CHANNELS.settings, () => getKinVoiceStatus())
  ipcMain.handle(KIN_VOICE_CHANNELS.change, (_event, change: unknown) => changeKinVoice(change))
  ipcMain.handle(KIN_VOICE_CHANNELS.pickFolder, () => pickKinVoiceFolder())
  ipcMain.handle(KIN_PIPER_CHANNELS.state, () => getKinPiperState())
  ipcMain.handle(KIN_PIPER_CHANNELS.install, () => installKinPiperVoice())
  ipcMain.handle(KIN_PIPER_CHANNELS.say, sayWithKinPiper)
  ipcMain.on(KIN_VOICE_CHANNELS.state, onKinVoiceState)
  ipcMain.on(KIN_VOICE_CHANNELS.talking, onKinVoiceTalking)
  void app.whenReady().then(() => {
    startKinReminders()
    startKinGoogleSession()
    startKinCalendar()
    startKinTasks()
    startKinAway()
    startKinNotch()
    startKinUpdates()
    startKinVoice()
  })
}
