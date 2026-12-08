// Kin player: search results shown under the mini TV.

export type KinVideoResult = {
  /** YouTube video id (11 characters). */
  id: string
  title: string
  channel: string
  /** "12:34", or null for a live stream. */
  length: string | null
  live: boolean
}

export const KIN_PLAYER_CHANNELS = {
  search: 'kin:player:search'
} as const

export const KIN_PLAYER_MAX_RESULTS = 6

export function kinVideoThumbnail(id: string): string {
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`
}
