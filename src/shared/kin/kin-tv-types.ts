// Kin: the mini TV copies the video playing in a Kin Browser tab (tab capture, picture only).

export type KinTvBox = { x: number; y: number; width: number; height: number }

export type KinTvTarget = {
  /** Browser guest the mirror follows. */
  guestId: number
  /** Tab-capture source id for getUserMedia ("tab"); valid about 10 s, so each update has a new one. */
  sourceId: string
  /** The playing video's box in the page, CSS pixels. */
  box: KinTvBox
  /** The page's viewport, CSS pixels. */
  viewport: { width: number; height: number }
}

export const KIN_TV_CHANNELS = {
  watch: 'kin:tv:watch',
  unwatch: 'kin:tv:unwatch',
  /** KinTvTarget, or null when no Kin page plays a video. */
  update: 'kin:tv:update'
} as const
