// Kin: the screen tests start Kin from its source code, next to the installed Kin of the person.
// Such a Kin must not take system-wide keys or show pop-ups on the desktop. Windows names them
// "Electron", and a click on one opens an empty Electron window ("electron.exe path-to-app").
import { app, Notification } from 'electron'

export function isKinTestRun(): boolean {
  return !app.isPackaged && Boolean(process.env.ORCA_E2E_USER_DATA_DIR)
}

/** Every pop-up of the app, also those of upstream, goes through this one method. */
export function silenceKinTestRun(): void {
  if (isKinTestRun()) {
    Notification.prototype.show = () => undefined
  }
}
