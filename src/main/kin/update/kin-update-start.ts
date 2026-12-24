// Kin: the end of the one-click update. The restart of the app calls this before it closes.
import { spawn } from 'node:child_process'
import { runWithLaunchPath } from '../../startup/shell-environment/hydrate-shell-path'
import { armUpdateInstallExitWatchdog } from '../../updater/update-install-exit-watchdog'
import { registerUpdaterService } from '../../updater/updater-service-slot'
import { writeKinJson } from '../kin-json-file'
import { cancelKinUpdate, takeKinUpdate } from './kin-update-service'

/** The installer waits until Kin is closed, leaves the terminals alone, and starts the new Kin. */
const INSTALLER_ARGS = ['--updated', '--force-run']

function startInstaller(file: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const installer = runWithLaunchPath(() =>
      spawn(file, INSTALLER_ARGS, { detached: true, stdio: 'ignore' })
    )
    installer.once('error', reject)
    installer.once('spawn', () => {
      installer.unref()
      resolve()
    })
  })
}

/** True: the installer runs and will start Kin again. An error: Kin must stay open. */
export async function startKinInstaller(): Promise<boolean> {
  const update = await takeKinUpdate()
  if (!update) {
    return false
  }
  try {
    if (process.env.KIN_UPDATE_DRY_RUN) {
      // A dry run stops here: it writes down what would start.
      writeKinJson('update-dry-run.json', { file: update.file, args: INSTALLER_ARGS })
    } else {
      await startInstaller(update.file)
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    await cancelKinUpdate(`The installer did not start: ${reason}`)
    throw error
  }
  // From here Kin closes as for an update of upstream: the chats go on, and nothing asks.
  registerUpdaterService({
    getUpdateStatus: () => ({ state: 'idle' }),
    isQuittingForUpdate: () => true,
    isNativeUpdateInstallUnderWay: () => true,
    applyTeamPolicyBeforeQuit: () => {},
    applyAutomaticUpdatesSetting: () => {}
  })
  armUpdateInstallExitWatchdog()
  return true
}
