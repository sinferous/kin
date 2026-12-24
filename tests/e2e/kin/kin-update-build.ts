// A build folder for the update tests: a file that stands in for the installer, and its facts.
// The tests run Kin with KIN_UPDATE_DRY_RUN, so nothing is ever installed.
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { ElectronApplication } from '@stablyai/playwright-test'

const INSTALLER = Buffer.alloc(24 * 1024 * 1024, 'stand-in for the Kin installer ')

export type KinTestBuild = {
  root: string
  /** Where "builds" appear. */
  folder: string
  installer: string
  bytes: Buffer
  /** For the start of Kin. */
  env: Record<string, string>
  /** The build that the running Kin says it is. */
  thisKinIs: (builtAt: number) => void
  /** The facts come last, as in a real build. */
  release: (builtAt: number, changes: { at: number; kind: 'new' | 'fix'; text: string }[]) => void
  remove: () => void
}

export function createKinTestBuild(): KinTestBuild {
  const root = mkdtempSync(path.join(os.tmpdir(), 'kin-update-'))
  const folder = path.join(root, 'dist')
  const own = path.join(root, 'kin-build.json')
  const installer = path.join(folder, 'Kin-Setup.exe')
  mkdirSync(folder)
  return {
    root,
    folder,
    installer,
    bytes: INSTALLER,
    env: { KIN_UPDATE_DRY_RUN: '1', KIN_UPDATE_TEST_BUILD: own },
    thisKinIs: (builtAt) =>
      writeFileSync(own, JSON.stringify({ builtAt, commit: 'a1b2c3d4e5f6', folder })),
    release: (builtAt, changes) => {
      writeFileSync(installer, INSTALLER)
      writeFileSync(
        path.join(folder, 'Kin-Setup.json'),
        JSON.stringify({
          builtAt,
          commit: 'f6e5d4c3b2a1',
          file: 'Kin-Setup.exe',
          size: INSTALLER.length,
          sha512: createHash('sha512').update(INSTALLER).digest('hex'),
          changes
        })
      )
    },
    remove: () => rmSync(root, { recursive: true, force: true })
  }
}

/** Kin looks each minute, and when the user comes back to its window. */
export async function comeBackToKin(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ app: electron, BrowserWindow }) => {
    electron.emit('browser-window-focus', {}, BrowserWindow.getAllWindows()[0])
  })
}
