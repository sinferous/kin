// Kin: looks for a newer installer in the build folder, and makes a checked copy when the user
// wants the update. It knows nothing about windows or programs.
import path from 'node:path'
import type { KinUpdateState } from '../../../shared/kin/kin-update-types'
import { copyKinInstaller } from './kin-update-copy'
import {
  isKinFolder,
  kinReleaseStamp,
  readKinRelease,
  type KinOwnBuild,
  type KinRelease
} from './kin-update-files'

export type KinUpdaterOptions = {
  own: KinOwnBuild | null
  supported: boolean
  /** Null: the folder where this build was made. Empty: Kin does not look. */
  folder: string | null
  /** Where the checked copy goes. */
  copy: string
  onState: (state: KinUpdateState) => void
}

export type KinPreparedUpdate = { file: string; builtAt: number }

export class KinUpdater {
  private readonly options: KinUpdaterOptions
  private state: KinUpdateState
  private release: KinRelease | null = null
  private prepared: KinPreparedUpdate | null = null
  private stamp = ''
  private looks: Promise<void> = Promise.resolve()

  constructor(options: KinUpdaterOptions) {
    this.options = options
    const { own, supported, folder } = options
    this.state = {
      own: own && { builtAt: own.builtAt, commit: own.commit },
      supported,
      folder: this.folderFor(folder),
      found: 'unknown',
      next: null,
      step: 'idle',
      percent: 0,
      error: ''
    }
  }

  getState(): KinUpdateState {
    return this.state
  }

  setFolder(folder: string | null): Promise<void> {
    this.stamp = ''
    this.release = null
    this.set({ folder: this.folderFor(folder), found: 'unknown', next: null, error: '' })
    return this.look()
  }

  /** One look after the other: an old answer must not come after a new one. */
  look(): Promise<void> {
    this.looks = this.looks.then(() => this.lookNow())
    return this.looks
  }

  /** Makes the checked copy for `takePrepared`. False: the state has the reason. */
  async prepare(): Promise<boolean> {
    if (this.state.step !== 'idle') {
      return false
    }
    this.set({ step: 'checking', percent: 0, error: '' })
    try {
      await this.look()
      const release = this.release
      if (!release) {
        throw new Error('The new installer is not in the folder now.')
      }
      const from = path.join(this.state.folder, release.file)
      await copyKinInstaller(from, this.options.copy, release, (percent) => this.set({ percent }))
      this.prepared = { file: this.options.copy, builtAt: release.builtAt }
      this.set({ step: 'ready', percent: 100 })
      return true
    } catch (error) {
      this.cancel(error instanceof Error ? error.message : String(error))
      return false
    }
  }

  takePrepared(): KinPreparedUpdate | null {
    const { prepared } = this
    this.prepared = null
    return prepared
  }

  /** Kin stays open, and the user reads why. */
  cancel(error: string): void {
    this.prepared = null
    this.set({ step: 'idle', percent: 0, error })
  }

  private folderFor(folder: string | null): string {
    return folder ?? this.options.own?.folder ?? ''
  }

  private async lookNow(): Promise<void> {
    const { own, supported } = this.options
    const { folder } = this.state
    if (!own || !supported || !folder) {
      return
    }
    const stamp = await kinReleaseStamp(folder)
    if (stamp && stamp === this.stamp) {
      return
    }
    const release = stamp ? await readKinRelease(folder) : null
    const there = release !== null || (await isKinFolder(folder))
    if (folder !== this.state.folder) {
      return
    }
    this.stamp = stamp
    if (release && release.builtAt > own.builtAt) {
      this.release = release
      const { builtAt, commit, changes } = release
      const since = changes.filter((change) => change.at > own.builtAt)
      this.set({ found: 'newer', next: { builtAt, commit, changes: since } })
    } else {
      this.release = null
      this.set({ found: release ? 'same' : there ? 'no-installer' : 'no-folder', next: null })
    }
  }

  private set(change: Partial<KinUpdateState>): void {
    const keys = Object.keys(change) as (keyof KinUpdateState)[]
    if (keys.some((key) => this.state[key] !== change[key])) {
      this.state = { ...this.state, ...change }
      this.options.onState(this.state)
    }
  }
}
