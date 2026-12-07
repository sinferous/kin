// Kin: what Windows reports as playing now (a browser tab, Spotify, ...).
export type KinMediaState =
  | { kind: 'unsupported' }
  | { kind: 'none' }
  | {
      kind: 'session'
      /** App id Windows reports, e.g. "chrome.exe" or "Spotify.exe". */
      app: string
      title: string
      artist: string
      album: string
      /** Windows playback status: Playing, Paused, Stopped, ... */
      status: string
      canNext: boolean
      canPrevious: boolean
      canToggle: boolean
      positionMs: number
      durationMs: number
      /** When Windows last updated the position (Unix ms). */
      updatedAt: number
      /** Cover art as a data URL, when the app gives one. */
      coverDataUrl: string | null
      /** The app's sound is muted; null while it has no audio stream (e.g. paused). */
      muted: boolean | null
    }

export type KinMediaCommand = 'toggle' | 'next' | 'previous' | 'mute' | 'unmute'

export const KIN_MEDIA_COMMANDS: readonly KinMediaCommand[] = [
  'toggle',
  'next',
  'previous',
  'mute',
  'unmute'
]

export const KIN_MEDIA_CHANNELS = {
  subscribe: 'kin:media:subscribe',
  unsubscribe: 'kin:media:unsubscribe',
  command: 'kin:media:command',
  update: 'kin:media:update',
  /** Finds the window that shows the playing video, for the mini TV. */
  findVideoWindow: 'kin:media:find-video-window'
} as const
