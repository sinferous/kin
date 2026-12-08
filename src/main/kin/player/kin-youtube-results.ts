// Kin player: reads video results out of a YouTube search page. YouTube puts the page's data in a
// `ytInitialData` script; each video in it is a `videoRenderer`. Pure, so it is tested without a network.
import { KIN_PLAYER_MAX_RESULTS, type KinVideoResult } from '../../../shared/kin/kin-player-types'

const DATA_MARKERS = ['var ytInitialData = ', 'window["ytInitialData"] = ']
const VIDEO_ID = /^[\w-]{11}$/

type Runs = { runs?: { text?: unknown }[]; simpleText?: unknown }

function text(value: unknown): string {
  const node = value as Runs | undefined
  if (typeof node?.simpleText === 'string') {
    return node.simpleText
  }
  if (Array.isArray(node?.runs)) {
    return node.runs.map((run) => (typeof run?.text === 'string' ? run.text : '')).join('')
  }
  return ''
}

function readInitialData(html: string): unknown {
  for (const marker of DATA_MARKERS) {
    const start = html.indexOf(marker)
    if (start === -1) {
      continue
    }
    const from = start + marker.length
    const end = html.indexOf(';</script>', from)
    if (end === -1) {
      continue
    }
    try {
      return JSON.parse(html.slice(from, end))
    } catch {
      return null
    }
  }
  return null
}

/** Depth-first, so results keep the page's order. */
function collectVideoRenderers(root: unknown, limit: number): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = []
  const stack: unknown[] = [root]
  while (stack.length > 0 && found.length < limit) {
    const node = stack.pop()
    if (!node || typeof node !== 'object') {
      continue
    }
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i -= 1) {
        stack.push(node[i])
      }
      continue
    }
    const record = node as Record<string, unknown>
    if (record.videoRenderer && typeof record.videoRenderer === 'object') {
      found.push(record.videoRenderer as Record<string, unknown>)
      continue
    }
    const values = Object.values(record)
    for (let i = values.length - 1; i >= 0; i -= 1) {
      stack.push(values[i])
    }
  }
  return found
}

export function parseYoutubeResults(
  html: string,
  limit = KIN_PLAYER_MAX_RESULTS
): KinVideoResult[] {
  const data = readInitialData(html)
  const results: KinVideoResult[] = []
  // Extra room: entries without an id or title are skipped.
  for (const video of collectVideoRenderers(data, limit * 2)) {
    const id = video.videoId
    const title = text(video.title)
    if (typeof id !== 'string' || !VIDEO_ID.test(id) || !title) {
      continue
    }
    const length = text(video.lengthText) || null
    const badges =
      JSON.stringify(video.badges ?? []) + JSON.stringify(video.thumbnailOverlays ?? [])
    results.push({
      id,
      title,
      channel: text(video.ownerText) || text(video.longBylineText),
      length,
      live: !length && /LIVE/.test(badges)
    })
    if (results.length >= limit) {
      break
    }
  }
  return results
}
