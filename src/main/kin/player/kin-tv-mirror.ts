// Kin: the Today column's mini TV copies the video playing in a Kin Browser tab.
// Once a second it finds the page with a playing <video> and that video's box. While a TV watches,
// it keeps that page painting (also when its tab is hidden) and copies the box about 12 times a
// second with capturePage, as small JPEG frames. Picture only: the sound stays in the tab.
// Same capture path as the browser screencast (holdPaint + capturePage); no media permission.
import { app, webContents, type WebContents } from 'electron'
import { browserManager } from '../../browser/guest-lifecycle/manager/browser-manager'
import {
  KIN_TV_CHANNELS,
  type KinTvBox,
  type KinTvFrame,
  type KinTvTarget
} from '../../../shared/kin/kin-tv-types'
import {
  kinTvCaptureRect,
  pickKinTvGuest,
  type KinTvCandidate
} from '../../../shared/kin/kin-tv-geometry'

const PROBE_MS = 1000
const FRAME_MS = 83
const IDLE_FRAME_MS = 250
const CAPTURE_TIMEOUT_MS = 1500
const PROBE_TIMEOUT_MS = 1500
/** Frame width sent to the TV: twice its on-screen width, for sharp pixels on HiDPI screens. */
const FRAME_WIDTH = 560
const JPEG_QUALITY = 72
/** An isolated world: the page's own scripts cannot change what the probe reads. */
const PROBE_WORLD_ID = 1771

const PROBE_SCRIPT = `(() => {
  let best = null
  let area = 0
  for (const v of document.querySelectorAll('video')) {
    if (v.paused || v.ended || v.readyState < 2) continue
    const r = v.getBoundingClientRect()
    if (r.width * r.height > area) {
      area = r.width * r.height
      best = r
    }
  }
  return best
    ? { x: best.x, y: best.y, width: best.width, height: best.height,
        viewportWidth: innerWidth, viewportHeight: innerHeight }
    : null
})()`

type Probe = KinTvBox & { viewportWidth: number; viewportHeight: number }

type Watch = {
  sender: WebContents
  probeTimer: NodeJS.Timeout
  frameTimer: NodeJS.Timeout | null
  probing: boolean
  guestId: number | null
  probe: Probe | null
  releasePaint: (() => void) | null
  lastSent: string
}

const watches = new Map<number, Watch>()
/** Pages whose media Chromium reports as playing (also silent or muted videos). */
const playingGuestIds = new Set<number>()
/** The page whose sound the mini TV's mute button controls. */
let lastMediaGuestId: number | null = null

app.on('web-contents-created', (_event, contents) => {
  contents.on('media-started-playing', () => playingGuestIds.add(contents.id))
  contents.on('media-paused', () => playingGuestIds.delete(contents.id))
  const id = contents.id
  contents.once('destroyed', () => playingGuestIds.delete(id))
})

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function readProbe(value: unknown): Probe | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const v = value as Record<string, unknown>
  const fields = [v.x, v.y, v.width, v.height, v.viewportWidth, v.viewportHeight]
  return fields.every(finite) ? (v as unknown as Probe) : null
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

async function probe(guest: WebContents): Promise<Probe | null> {
  try {
    const result = await withTimeout(
      guest.executeJavaScriptInIsolatedWorld(PROBE_WORLD_ID, [{ code: PROBE_SCRIPT }]),
      PROBE_TIMEOUT_MS
    )
    return readProbe(result)
  } catch {
    return null
  }
}

/** Kin Browser pages that may be playing a video. */
function candidateGuests(currentId: number | null): WebContents[] {
  const guests: WebContents[] = []
  for (const guestId of new Set(browserManager.getWebContentsIdByTabId().values())) {
    const guest = webContents.fromId(guestId)
    if (!guest || guest.isDestroyed()) {
      continue
    }
    if (
      guestId === currentId ||
      playingGuestIds.has(guestId) ||
      guest.isCurrentlyAudible() ||
      guest.isAudioMuted()
    ) {
      guests.push(guest)
    }
  }
  return guests
}

function setTarget(watch: Watch, guestId: number | null): void {
  if (watch.guestId === guestId) {
    return
  }
  watch.releasePaint?.()
  watch.releasePaint = null
  watch.guestId = guestId
  if (guestId !== null) {
    // A hidden tab stops drawing; the hold keeps its frames coming while the TV shows it.
    try {
      watch.releasePaint = browserManager.holdPaintForCapture(guestId)
    } catch {
      watch.releasePaint = null
    }
  }
}

function sendTarget(watch: Watch, target: KinTvTarget | null): void {
  const key = JSON.stringify(target)
  if (key !== watch.lastSent && !watch.sender.isDestroyed()) {
    watch.lastSent = key
    watch.sender.send(KIN_TV_CHANNELS.update, target)
  }
}

async function probeTick(watch: Watch): Promise<void> {
  if (watch.probing || watch.sender.isDestroyed()) {
    return
  }
  watch.probing = true
  try {
    const guests = candidateGuests(watch.guestId)
    const probes = await Promise.all(guests.map((guest) => probe(guest)))
    if (watches.get(watch.sender.id) !== watch) {
      return
    }
    const candidates: KinTvCandidate[] = guests.map((guest, i) => ({
      guestId: guest.id,
      box: probes[i]
    }))
    const guestId = pickKinTvGuest(candidates, watch.guestId)
    setTarget(watch, guestId)
    const index = guests.findIndex((guest) => guest.id === guestId)
    watch.probe = index === -1 ? null : probes[index]
    if (guestId === null || index === -1) {
      sendTarget(watch, null)
      return
    }
    lastMediaGuestId = guestId
    sendTarget(watch, { guestId, title: guests[index].getTitle() })
  } catch {
    // A page that closes mid-probe: the next tick looks again.
  } finally {
    watch.probing = false
  }
}

async function captureFrame(watch: Watch): Promise<void> {
  const { guestId, probe: found } = watch
  if (guestId === null || !found || watch.sender.isDestroyed()) {
    return
  }
  const guest = webContents.fromId(guestId)
  if (!guest || guest.isDestroyed()) {
    return
  }
  const rect = kinTvCaptureRect(
    found,
    { width: found.viewportWidth, height: found.viewportHeight },
    guest.getZoomFactor()
  )
  if (!rect) {
    return
  }
  const image = await withTimeout(guest.capturePage(rect, { stayHidden: true }), CAPTURE_TIMEOUT_MS)
  if (!image || image.isEmpty() || watches.get(watch.sender.id) !== watch) {
    return
  }
  const size = image.getSize()
  const small =
    size.width > FRAME_WIDTH ? image.resize({ width: FRAME_WIDTH, quality: 'good' }) : image
  const frame: KinTvFrame = { guestId, jpeg: small.toJPEG(JPEG_QUALITY) }
  if (!watch.sender.isDestroyed()) {
    watch.sender.send(KIN_TV_CHANNELS.frame, frame)
  }
}

/** Captures one frame, then waits the rest of the frame time; a slow capture never piles up. */
function scheduleFrames(watch: Watch): void {
  const started = Date.now()
  void captureFrame(watch)
    .catch(() => {})
    .finally(() => {
      if (watches.get(watch.sender.id) !== watch) {
        return
      }
      // Nothing to show: look less often.
      const frameMs = watch.guestId === null ? IDLE_FRAME_MS : FRAME_MS
      const wait = Math.max(10, frameMs - (Date.now() - started))
      watch.frameTimer = setTimeout(() => scheduleFrames(watch), wait)
    })
}

export function watchKinTv(sender: WebContents): void {
  if (watches.has(sender.id)) {
    return
  }
  const watch: Watch = {
    sender,
    probeTimer: setInterval(() => void probeTick(watch), PROBE_MS),
    frameTimer: null,
    probing: false,
    guestId: null,
    probe: null,
    releasePaint: null,
    lastSent: ''
  }
  watches.set(sender.id, watch)
  sender.once('destroyed', () => unwatchKinTv(sender.id))
  void probeTick(watch)
  scheduleFrames(watch)
}

export function unwatchKinTv(senderId: number): void {
  const watch = watches.get(senderId)
  if (!watch) {
    return
  }
  watches.delete(senderId)
  clearInterval(watch.probeTimer)
  if (watch.frameTimer) {
    clearTimeout(watch.frameTimer)
  }
  setTarget(watch, null)
}

/** The Kin page playing sound now: the one the TV shows, else one that sounds, else the last one. */
function kinMediaGuest(): WebContents | null {
  const ids: number[] = []
  for (const watch of watches.values()) {
    if (watch.guestId !== null) {
      ids.push(watch.guestId)
    }
  }
  for (const guest of candidateGuests(null)) {
    if (guest.isCurrentlyAudible()) {
      ids.push(guest.id)
    }
  }
  if (lastMediaGuestId !== null) {
    ids.push(lastMediaGuestId)
  }
  for (const id of ids) {
    const guest = webContents.fromId(id)
    if (guest && !guest.isDestroyed()) {
      lastMediaGuestId = id
      return guest
    }
  }
  return null
}

/** Mute state of Kin's own playing page, or null when no Kin page plays. */
export function readKinMediaMuted(): boolean | null {
  const guest = kinMediaGuest()
  return guest ? guest.isAudioMuted() : null
}

/** Mutes Kin's own playing page the way its tab's speaker button does. False when none plays. */
export function setKinMediaMuted(muted: boolean): boolean {
  const guest = kinMediaGuest()
  if (!guest) {
    return false
  }
  browserManager.setGuestAudioMuted(guest, muted)
  return true
}

app.once('will-quit', () => {
  // Deleting from a Map while iterating it is safe.
  for (const id of watches.keys()) {
    unwatchKinTv(id)
  }
})
