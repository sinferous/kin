// Kin player: YouTube search for the mini TV's result list. Uses the browser profile's session, so
// results match what the Browser pane would show (same sign-in and consent cookies).
import { session } from 'electron'
import type { KinVideoResult } from '../../../shared/kin/kin-player-types'
import { parseYoutubeResults } from './kin-youtube-results'

const BROWSER_PARTITION = /^persist:orca-browser(-[\w-]+)?$/
const MAX_QUERY = 200
const TIMEOUT_MS = 15_000

export async function searchKinVideos(
  query: unknown,
  partition: unknown
): Promise<KinVideoResult[]> {
  if (typeof query !== 'string' || typeof partition !== 'string') {
    throw new Error('Invalid search.')
  }
  const words = query.trim().slice(0, MAX_QUERY)
  if (!words) {
    return []
  }
  // Only a browser profile's session: never the app's own.
  if (!BROWSER_PARTITION.test(partition)) {
    throw new Error('Invalid search.')
  }
  const url = new URL('https://www.youtube.com/results')
  url.searchParams.set('search_query', words)
  const target = session.fromPartition(partition)
  const response = await target.fetch(url.toString(), {
    headers: { 'User-Agent': target.getUserAgent() },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  })
  if (!response.ok) {
    throw new Error(`YouTube answered ${response.status}.`)
  }
  const results = parseYoutubeResults(await response.text())
  if (results.length === 0) {
    throw new Error('No videos found.')
  }
  return results
}
