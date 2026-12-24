// Kin talk: Piper, the voice that Kin downloads. Shared by main, preload and the page.

export const KIN_PIPER_CHANNELS = {
  state: 'kin:piper:state',
  install: 'kin:piper:install',
  say: 'kin:piper:say'
} as const

/** The value of `voice` in the settings that means Piper; all others are Windows voices. */
export const KIN_PIPER_VOICE = 'Piper'

export type KinPiperState =
  /** This computer cannot run it. */
  | { step: 'unsupported' }
  | { step: 'missing'; megabytes: number; error?: string }
  | { step: 'downloading'; percent: number }
  | { step: 'ready' }

export type KinPiperSound = { samples: Float32Array<ArrayBuffer>; rate: number }

/** Main to the voice process. */
export type KinPiperRequest =
  | { type: 'load'; engine: string; model: string; tokens: string; dataDir: string }
  | { type: 'say'; id: number; text: string }

/** The voice process to main. No `sound`: this sentence could not be made. */
export type KinPiperReply = { id: number; sound?: KinPiperSound }
