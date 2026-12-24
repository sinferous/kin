// Kin: the person picks their Google "Desktop app" OAuth file (a small JSON download).
import { readFileSync, statSync } from 'node:fs'
import { app, BrowserWindow, dialog } from 'electron'
import { getTrustedUIRendererWindow } from '../../ipc/ui'
import type { KinGoogleApp } from './kin-google-auth'
import { parseGoogleClientFile } from './kin-google-client-file'

const MAX_APP_FILE_BYTES = 64 * 1024

/** Windows gives an error when the Downloads folder is gone. Then the picker opens somewhere else. */
function downloadsFolder(): string | undefined {
  try {
    return app.getPath('downloads')
  } catch {
    return undefined
  }
}

/** The app in the picked file, why it isn't one, or null when the picker was closed. */
export async function pickGoogleAppFile(): Promise<
  { ok: true; app: KinGoogleApp } | { ok: false; message: string } | null
> {
  const parent = getTrustedUIRendererWindow() ?? BrowserWindow.getFocusedWindow()
  const options: Electron.OpenDialogOptions = {
    title: 'Choose your Google app file',
    defaultPath: downloadsFolder(),
    filters: [{ name: 'Google app file', extensions: ['json'] }],
    properties: ['openFile']
  }
  const picked = parent
    ? await dialog.showOpenDialog(parent, options)
    : await dialog.showOpenDialog(options)
  const file = picked.filePaths[0]
  if (picked.canceled || !file) {
    return null
  }
  if (statSync(file).size > MAX_APP_FILE_BYTES) {
    return { ok: false, message: 'That file is too big to be a Google app file.' }
  }
  const parsed = parseGoogleClientFile(readFileSync(file, 'utf8'))
  return parsed.ok
    ? { ok: true, app: { clientId: parsed.clientId, clientSecret: parsed.clientSecret } }
    : parsed
}
