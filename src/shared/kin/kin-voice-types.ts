// Kin voice: talk to the last open chat from any app. Shared by main, preload and the page.
import { KIN_PIPER_VOICE } from './kin-piper-types'

export const KIN_VOICE_CHANNELS = {
  /** Main to page: a system-wide key, or Esc while Kin listens. */
  action: 'kin:voice:action',
  /** Page to main: what the notch (or Kin's own pill) shows. */
  state: 'kin:voice:state',
  settings: 'kin:voice:settings',
  change: 'kin:voice:change',
  /** Page to main: Kin speaks now, so the page must not be slowed down. */
  talking: 'kin:voice:talking',
  pickFolder: 'kin:voice:pickFolder'
} as const

export type KinVoiceAction = 'toggle' | 'cancel' | 'read'

export type KinVoicePhase =
  | 'idle'
  | 'listening'
  | 'finishing'
  /** The words are shown and go to the chat when the time is up; Esc stops that. */
  | 'countdown'
  | 'sent'
  /** The words are in the chat but not sent: the person presses Enter. */
  | 'held'
  | 'cancelled'
  | 'error'

export type KinVoiceState = {
  phase: KinVoicePhase
  /** The chat's workspace name. */
  chat: string
  /** The words so far, or a short message for `held` and `error`. */
  text: string
  /** Length of the countdown; only with `countdown`. */
  ms?: number
}

export type KinVoiceSettings = {
  /** Electron accelerator for the system-wide key; '' is off. */
  key: string
  /** Send by itself after the countdown. Off: the words wait in the chat. */
  autoSend: boolean
  /** Folders whose note names (client and project names) the dictionary learns. */
  nameFolders: string[]
  /** Kin says nothing. */
  muted: boolean
  /** System-wide key that reads the last answer aloud, or stops it; '' is off. */
  readKey: string
  /** Piper, or the name of a Windows voice. One that is not there: the first English one. */
  voice: string
  /** What Kin calls the person in its spoken lines; '' is no name. */
  callMe: string
}

export type KinVoiceStatus = {
  settings: KinVoiceSettings
  /** False when another app holds the key. */
  keyReady: boolean
  readKeyReady: boolean
  /** The names that the folders gave. */
  names: string[]
}

export const KIN_VOICE_DEFAULTS: KinVoiceSettings = {
  key: 'Control+Shift+Space',
  autoSend: true,
  nameFolders: [],
  muted: false,
  readKey: 'Control+Shift+Alt+Space',
  voice: KIN_PIPER_VOICE,
  callMe: 'Boss'
}

export const KIN_VOICE_IDLE: KinVoiceState = { phase: 'idle', chat: '', text: '' }

/** While these show, Esc belongs to Kin. */
export function isKinVoiceBusy(phase: KinVoicePhase): boolean {
  return phase === 'listening' || phase === 'finishing' || phase === 'countdown'
}
