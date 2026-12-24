import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const { getPath, showOpenDialog } = vi.hoisted(() => ({
  getPath: vi.fn(),
  showOpenDialog: vi.fn()
}))
vi.mock('electron', () => ({
  app: { getPath },
  BrowserWindow: { getFocusedWindow: () => null },
  dialog: { showOpenDialog }
}))
vi.mock('../../ipc/ui', () => ({ getTrustedUIRendererWindow: () => null }))

import { pickGoogleAppFile } from './kin-google-app-file'

let folder: string
const APP = { clientId: 'kin-test.apps.googleusercontent.com', clientSecret: 'TEST-ONLY' }

beforeEach(() => {
  folder = mkdtempSync(path.join(os.tmpdir(), 'kin-app-file-'))
  const file = path.join(folder, 'app.json')
  const installed = { client_id: APP.clientId, client_secret: APP.clientSecret }
  writeFileSync(file, JSON.stringify({ installed }))
  showOpenDialog.mockReset().mockResolvedValue({ canceled: false, filePaths: [file] })
  getPath.mockReset()
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

it('opens the picker in the Downloads folder', async () => {
  getPath.mockReturnValue(folder)
  expect(await pickGoogleAppFile()).toEqual({ ok: true, app: APP })
  expect(showOpenDialog.mock.calls[0][0].defaultPath).toBe(folder)
})

it('still opens the picker when Windows has no Downloads folder', async () => {
  getPath.mockImplementation(() => {
    throw new Error("Failed to get 'downloads' path")
  })
  expect(await pickGoogleAppFile()).toEqual({ ok: true, app: APP })
  expect(showOpenDialog.mock.calls[0][0].defaultPath).toBeUndefined()
})
