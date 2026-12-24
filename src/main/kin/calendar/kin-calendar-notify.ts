// Kin calendar: the meeting notification and what a click on it opens.
import { Notification, shell } from 'electron'
import type { KinMeeting } from '../../../shared/kin/kin-calendar-types'
import { KIN_REMINDER_CHANNELS } from '../../../shared/kin/kin-reminder-types'
import { getTrustedUIRendererWindow } from '../../ipc/ui'
import { safelyRevealWindow } from '../../window/activation/focus-existing-window'
import { canKinNotify } from '../kin-test-run'
import { sendKinNotchAlert } from '../notch/kin-notch-feed'

/** Shown notifications stay referenced until closed, or Windows drops their click handler. */
const shown = new Set<Notification>()

/** Opens the meeting's https link; without one, shows the Today column. */
export function openMeeting(meeting: KinMeeting | undefined): void {
  if (meeting?.joinUrl && new URL(meeting.joinUrl).protocol === 'https:') {
    void shell.openExternal(meeting.joinUrl)
    return
  }
  const window = getTrustedUIRendererWindow()
  if (window) {
    safelyRevealWindow(window)
    // Same signal as a clicked reminder: open the Today column.
    window.webContents.send(KIN_REMINDER_CHANNELS.reveal)
  }
}

export function openEventPage(meeting: KinMeeting | undefined): void {
  if (meeting?.webUrl) {
    void shell.openExternal(meeting.webUrl)
  }
}

/** `latest` finds the meeting again at click time, in case it moved or got a link since. */
export function notifyMeeting(
  meeting: KinMeeting,
  text: { title: string; body: string },
  latest: (key: string) => KinMeeting | undefined
): void {
  // Kin Notch, when it runs, shows the meeting instead of a Windows toast.
  if (sendKinNotchAlert({ kind: 'meeting', ...text, key: meeting.key })) {
    return
  }
  if (!canKinNotify()) {
    return
  }
  const notification = new Notification({ ...text, timeoutType: 'never' })
  shown.add(notification)
  const release = (): void => {
    shown.delete(notification)
  }
  notification.on('click', () => {
    openMeeting(latest(meeting.key) ?? meeting)
    release()
  })
  notification.on('close', release)
  notification.on('failed', release)
  notification.show()
}
