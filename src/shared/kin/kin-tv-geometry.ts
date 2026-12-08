// Kin: pure helpers for the mini TV mirror (which page to follow, which part of its frame to draw).
import type { KinTvBox } from './kin-tv-types'

type Size = { width: number; height: number }

export type KinTvCandidate = {
  guestId: number
  /** The largest playing video's box in the page, or null when nothing plays. */
  box: KinTvBox | null
}

/** Keeps the page already shown while it still plays; else the page with the biggest playing video. */
export function pickKinTvGuest(
  candidates: KinTvCandidate[],
  currentId: number | null
): number | null {
  const playing = candidates.filter((c) => c.box && c.box.width > 0 && c.box.height > 0)
  if (currentId !== null && playing.some((c) => c.guestId === currentId)) {
    return currentId
  }
  let best: KinTvCandidate | null = null
  for (const candidate of playing) {
    const area = candidate.box!.width * candidate.box!.height
    if (!best || area > best.box!.width * best.box!.height) {
      best = candidate
    }
  }
  return best ? best.guestId : null
}

/**
 * Where the video box lies in a captured frame. Tab capture scales the viewport into the frame and
 * letterboxes it when the aspect differs; the box is clipped to the viewport first.
 */
export function kinTvSourceRect(frame: Size, viewport: Size, box: KinTvBox): KinTvBox | null {
  if (frame.width <= 0 || frame.height <= 0 || viewport.width <= 0 || viewport.height <= 0) {
    return null
  }
  const left = Math.max(0, box.x)
  const top = Math.max(0, box.y)
  const right = Math.min(viewport.width, box.x + box.width)
  const bottom = Math.min(viewport.height, box.y + box.height)
  if (right - left < 1 || bottom - top < 1) {
    return null
  }
  const scale = Math.min(frame.width / viewport.width, frame.height / viewport.height)
  const offsetX = (frame.width - viewport.width * scale) / 2
  const offsetY = (frame.height - viewport.height * scale) / 2
  return {
    x: offsetX + left * scale,
    y: offsetY + top * scale,
    width: (right - left) * scale,
    height: (bottom - top) * scale
  }
}

/**
 * The area to pass to webContents.capturePage: the video box (CSS pixels) clipped to the viewport,
 * scaled by the page zoom into window pixels (DIP), in whole pixels. Null when out of view.
 */
export function kinTvCaptureRect(box: KinTvBox, viewport: Size, zoom: number): KinTvBox | null {
  const scale = Number.isFinite(zoom) && zoom > 0 ? zoom : 1
  const rect = kinTvSourceRect(
    { width: viewport.width * scale, height: viewport.height * scale },
    viewport,
    box
  )
  if (!rect) {
    return null
  }
  const x = Math.floor(rect.x)
  const y = Math.floor(rect.y)
  const width = Math.ceil(rect.x + rect.width) - x
  const height = Math.ceil(rect.y + rect.height) - y
  return width >= 2 && height >= 2 ? { x, y, width, height } : null
}

/** The centered part of `source` with the screen's aspect, so the video fills the TV (cover). */
export function kinTvCoverRect(source: KinTvBox, screen: Size): KinTvBox {
  if (screen.width <= 0 || screen.height <= 0) {
    return source
  }
  const want = screen.width / screen.height
  const have = source.width / source.height
  if (have > want) {
    const width = source.height * want
    return { ...source, x: source.x + (source.width - width) / 2, width }
  }
  const height = source.width / want
  return { ...source, y: source.y + (source.height - height) / 2, height }
}

/** Windows reports Kin's own pages under its app id ("com.stablyai.orca"), Kin.exe or electron.exe (dev). */
export function isKinOwnMediaApp(app: string): boolean {
  const id = app.toLowerCase()
  if (id.includes('stablyai')) {
    return true
  }
  const base = (id.split(/[\\/!]/).pop() ?? id).replace(/\.exe$/, '')
  return base === 'kin' || base === 'electron'
}
