import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as SlotModule from '../../updater/updater-service-slot'

const mocks = vi.hoisted(() => ({
  spawn: vi.fn(),
  take: vi.fn(),
  cancel: vi.fn(),
  write: vi.fn(),
  arm: vi.fn()
}))

vi.mock('node:child_process', () => ({ spawn: mocks.spawn }))
vi.mock('./kin-update-service', () => ({
  takeKinUpdate: mocks.take,
  cancelKinUpdate: mocks.cancel
}))
vi.mock('../kin-json-file', () => ({ writeKinJson: mocks.write }))
vi.mock('../../startup/shell-environment/hydrate-shell-path', () => ({
  runWithLaunchPath: (action: () => unknown) => action()
}))
vi.mock('../../updater/update-install-exit-watchdog', () => ({
  armUpdateInstallExitWatchdog: mocks.arm
}))

let slot: typeof SlotModule
let startKinInstaller: () => Promise<boolean>

/** The program answers with this event, as a real start does. */
function programSays(event: 'spawn' | 'error', value?: Error): { unref: ReturnType<typeof vi.fn> } {
  const program = Object.assign(new EventEmitter(), { unref: vi.fn() })
  mocks.spawn.mockImplementation(() => {
    queueMicrotask(() => program.emit(event, value))
    return program
  })
  return program
}

describe('the start of the installer', () => {
  beforeEach(async () => {
    vi.resetModules()
    vi.resetAllMocks()
    slot = await import('../../updater/updater-service-slot')
    startKinInstaller = (await import('./kin-update-start')).startKinInstaller
    mocks.take.mockResolvedValue({ file: 'C:/profile/Kin-Setup.exe', builtAt: 5 })
  })

  afterEach(() => vi.unstubAllEnvs())

  it('does nothing at a normal restart', async () => {
    mocks.take.mockResolvedValue(null)
    await expect(startKinInstaller()).resolves.toBe(false)
    expect(mocks.spawn).not.toHaveBeenCalled()
    expect(slot.isQuittingForUpdate()).toBe(false)
  })

  it('starts the checked copy on its own, then Kin closes for an update', async () => {
    const program = programSays('spawn')
    await expect(startKinInstaller()).resolves.toBe(true)
    expect(mocks.spawn).toHaveBeenCalledExactlyOnceWith(
      'C:/profile/Kin-Setup.exe',
      ['--updated', '--force-run'],
      { detached: true, stdio: 'ignore' }
    )
    expect(program.unref).toHaveBeenCalled()
    expect(slot.isQuittingForUpdate()).toBe(true)
    expect(mocks.arm).toHaveBeenCalled()
  })

  it('keeps Kin open when the installer does not start', async () => {
    programSays('error', new Error('blocked by the virus scanner'))
    await expect(startKinInstaller()).rejects.toThrow('blocked')
    expect(mocks.cancel).toHaveBeenCalledWith(
      'The installer did not start: blocked by the virus scanner'
    )
    expect(slot.isQuittingForUpdate()).toBe(false)
    expect(mocks.arm).not.toHaveBeenCalled()
  })

  it('writes down the start in a dry run, and starts nothing', async () => {
    vi.stubEnv('KIN_UPDATE_DRY_RUN', '1')
    await expect(startKinInstaller()).resolves.toBe(true)
    expect(mocks.spawn).not.toHaveBeenCalled()
    expect(mocks.write).toHaveBeenCalledWith('update-dry-run.json', {
      file: 'C:/profile/Kin-Setup.exe',
      args: ['--updated', '--force-run']
    })
    expect(slot.isQuittingForUpdate()).toBe(true)
  })
})
