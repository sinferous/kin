// Kin: the mini TV copies the video playing in a Kin Browser tab (picture only; the sound stays in the tab).

export type KinTvBox = { x: number; y: number; width: number; height: number }

/** What the TV follows now; null in the update channel when no Kin page plays a video. */
export type KinTvTarget = {
  /** Browser guest the mirror follows. */
  guestId: number
  /** The page's title, for when Windows reports no media session for it. */
  title: string
}

export type KinTvFrame = {
  guestId: number
  /** JPEG of the video's box. */
  jpeg: Uint8Array
}

export const KIN_TV_CHANNELS = {
  watch: 'kin:tv:watch',
  unwatch: 'kin:tv:unwatch',
  /** KinTvTarget | null */
  update: 'kin:tv:update',
  /** KinTvFrame */
  frame: 'kin:tv:frame'
} as const
