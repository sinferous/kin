// Kin: the one-click update in the app: its setting, a look every minute, and the windows that
// show it. Kin only asks for the time of one small file, so it never holds the build folder.
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { app, dialog, type WebContents } from 'electron'
import { z } from 'zod'
import {
  KIN_UPDATE_CHANNELS,
  type KinUpdateFolderChoice,
  type KinUpdateState
} from '../../../shared/kin/kin-update-types'
import { getTrustedUIRendererWindow } from '../../ipc/ui'
import { readKinJson, writeKinJson } from '../kin-json-file'
import { KinSubscribers } from '../kin-subscribers'
import { readKinOwnBuild, type KinOwnBuild } from './kin-update-files'
import { KinUpdater, type KinPreparedUpdate } from './kin-updater'

const SETTINGS = 'update.json'
const LOOK_MS = 60_000
/** The installer that started this Kin may still hold its own file. */
const REMOVE_COPY_MS = 60_000

const savedSchema = z.object({
  /** Null: the folder where this build was made. Empty: off. */
  folder: z.string().nullable().catch(null),
  /** The build whose installer started last. 0: none. */
  tried: z.number().catch(0)
})

type Saved = z.infer<typeof savedSchema>

const subscribers = new KinSubscribers<KinUpdateState>(KIN_UPDATE_CHANNELS.update)
let started: Promise<KinUpdater> | null = null

const readSaved = (): Saved => savedSchema.parse(readKinJson(SETTINGS) ?? {})
const save = (change: Partial<Saved>): void => writeKinJson(SETTINGS, { ...readSaved(), ...change })

/** Kin from its source code has no build. A test gives one, so that it can run the whole way. */
function ownBuild(): Promise<KinOwnBuild | null> {
  const file = app.isPackaged
    ? path.join(process.resourcesPath, 'kin-build.json')
    : process.env.KIN_UPDATE_TEST_BUILD
  return file ? readKinOwnBuild(file) : Promise.resolve(null)
}

async function start(): Promise<KinUpdater> {
  const own = await ownBuild()
  const { folder, tried } = readSaved()
  const copy = path.join(app.getPath('userData'), 'kin', 'update', 'Kin-Setup.exe')
  const updater = new KinUpdater({
    own,
    supported: process.platform === 'win32',
    folder,
    copy,
    onState: (state) => subscribers.send(state)
  })
  if (tried > 0) {
    save({ tried: 0 })
    if (own && own.builtAt < tried) {
      updater.cancel('The last update did not finish. This is still the old Kin. Try again.')
    }
  }
  if (own) {
    void updater.look()
    setInterval(() => void updater.look(), LOOK_MS).unref()
    app.on('browser-window-focus', () => void updater.look())
    setTimeout(() => {
      if (updater.getState().step === 'idle') {
        void rm(path.dirname(copy), { recursive: true, force: true }).catch(() => undefined)
      }
    }, REMOVE_COPY_MS).unref()
  }
  return updater
}

/** Call once when the app is ready. */
export function startKinUpdates(): void {
  started ??= start()
}

export async function getKinUpdate(sender: WebContents): Promise<KinUpdateState> {
  subscribers.add(sender)
  return (await (started ??= start())).getState()
}

/** For "Check for Updates" in the menu: Kin does not wait for the next minute. */
export async function lookForKinUpdate(): Promise<void> {
  await (await started)?.look()
}

export async function chooseKinUpdateFolder(choice: KinUpdateFolderChoice): Promise<void> {
  const updater = await (started ??= start())
  let folder: string | null = choice === 'off' ? '' : null
  if (choice === 'pick') {
    const window = getTrustedUIRendererWindow()
    const options = {
      defaultPath: updater.getState().folder || undefined,
      properties: ['openDirectory' as const]
    }
    const picked = await (window
      ? dialog.showOpenDialog(window, options)
      : dialog.showOpenDialog(options))
    if (picked.canceled || picked.filePaths.length === 0) {
      return
    }
    folder = picked.filePaths[0]
  }
  save({ folder })
  await updater.setFolder(folder)
}

export async function prepareKinUpdate(): Promise<boolean> {
  return (await started)?.prepare() ?? false
}

/** The window could not close. A reason from the installer itself stays. */
export async function cancelKinUpdate(reason: string): Promise<void> {
  const updater = await started
  if (updater?.getState().step === 'ready') {
    save({ tried: 0 })
    updater.cancel(reason)
  }
}

/** Null: the user did not ask for an update. The next start checks if the new Kin is there. */
export async function takeKinUpdate(): Promise<KinPreparedUpdate | null> {
  const prepared = (await started)?.takePrepared() ?? null
  if (prepared) {
    save({ tried: prepared.builtAt })
  }
  return prepared
}
