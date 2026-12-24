// Kin: the one-click update. Each installer build writes its facts next to the installer.
// Kin compares them with its own build, checks a copy of the installer and starts it.
export type KinBuild = {
  /** The time of the build is its number. */
  builtAt: number
  commit: string
}

export type KinBuildChange = { at: number; kind: 'new' | 'fix'; text: string }

/** An installer that is newer than this Kin. */
export type KinNextBuild = KinBuild & { changes: KinBuildChange[] }

export type KinUpdateFound = 'unknown' | 'no-folder' | 'no-installer' | 'same' | 'newer'

export type KinUpdateState = {
  /** Null: this Kin runs from its source code, so it has no build. */
  own: KinBuild | null
  /** False: this system installs by hand. */
  supported: boolean
  /** Empty: Kin does not look for new builds. */
  folder: string
  found: KinUpdateFound
  next: KinNextBuild | null
  /** `ready`: the checked copy waits for Kin to close. */
  step: 'idle' | 'checking' | 'ready'
  percent: number
  error: string
}

export type KinUpdateFolderChoice = 'pick' | 'off' | 'default'

export const KIN_UPDATE_CHANNELS = {
  state: 'kin:update:state',
  update: 'kin:update:update',
  prepare: 'kin:update:prepare',
  cancel: 'kin:update:cancel',
  folder: 'kin:update:folder'
} as const
