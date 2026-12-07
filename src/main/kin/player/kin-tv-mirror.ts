// Kin: the Today column's mini TV copies the video playing in a Kin Browser tab.
// Once a second it finds the page with a playing <video> and that video's box, keeps the page
// painting while its tab is hidden, and sends the renderer a tab-capture source id. The renderer
// pulls the picture with getUserMedia and draws only the video's box; the sound stays in the tab.
import { app, webContents, type WebContents } from 'electron'
import { browserManager } from '../../browser/guest-lifecycle/manager/browser-manager'
import { KIN_TV_CHANNELS, type KinTvBox, type KinTvTarget } from '../../../shared/kin/kin-tv-types'
import { pickKinTvGuest, type KinTvCandidate } from '../../../shared/kin/kin-tv-geometry'

const TICK_MS = 1000
const PROBE_TIMEOUT_MS = 1500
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
  timer: NodeJS.Timeout
  busy: boolean
  guestId: number | null
  releasePaint: (() => void) | null
}

const watches = new Map<number, Watch>()
/** The page whose sound the mini TV's mute button controls. */
let lastMediaGuestId: number | null = null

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

async function probe(guest: WebContents): Promise<Probe | null> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), PROBE_TIMEOUT_MS)
  })
  try {
    const result = await Promise.race([
      guest.executeJavaScriptInIsolatedWorld(PROBE_WORLD_ID, [{ code: PROBE_SCRIPT }]),
      timeout
    ])
    return readProbe(result)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Kin Browser pages that may play: sounding, muted (a muted video still plays) or already shown. */
function candidateGuests(currentId: number | null): WebContents[] {
  const guests: WebContents[] = []
  for (const guestId of new Set(browserManager.getWebContentsIdByTabId().values())) {
    const guest = webContents.fromId(guestId)
    if (!guest || guest.isDestroyed()) {
      continue
    }
    if (guestId === currentId || guest.isCurrentlyAudible() || guest.isAudioMuted()) {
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

async function tick(sender: WebContents, watch: Watch): Promise<void> {
  if (watch.busy || sender.isDestroyed()) {
    return
  }
  watch.busy = true
  try {
    const guests = candidateGuests(watch.guestId)
    const probes = await Promise.all(guests.map((guest) => probe(guest)))
    if (!watches.has(sender.id) || sender.isDestroyed()) {
      return
    }
    const candidates: KinTvCandidate[] = guests.map((guest, i) => ({
      guestId: guest.id,
      box: probes[i]
    }))
    const guestId = pickKinTvGuest(candidates, watch.guestId)
    setTarget(watch, guestId)
    const index = guests.findIndex((guest) => guest.id === guestId)
    const found = index !== -1 ? probes[index] : null
    if (guestId === null || !found) {
      sender.send(KIN_TV_CHANNELS.update, null)
      return
    }
    lastMediaGuestId = guestId
    const target: KinTvTarget = {
      guestId,
      sourceId: guests[index].getMediaSourceId(sender),
      box: { x: found.x, y: found.y, width: found.width, height: found.height },
      viewport: { width: found.viewportWidth, height: found.viewportHeight }
    }
    sender.send(KIN_TV_CHANNELS.update, target)
  } catch {
    // A page that closes mid-probe: the next tick looks again.
  } finally {
    watch.busy = false
  }
}

export function watchKinTv(sender: WebContents): void {
  if (watches.has(sender.id)) {
    return
  }
  const watch: Watch = {
    timer: setInterval(() => void tick(sender, watch), TICK_MS),
    busy: false,
    guestId: null,
    releasePaint: null
  }
  watches.set(sender.id, watch)
  sender.once('destroyed', () => unwatchKinTv(sender.id))
  void tick(sender, watch)
}

export function unwatchKinTv(senderId: number): void {
  const watch = watches.get(senderId)
  if (!watch) {
    return
  }
  clearInterval(watch.timer)
  setTarget(watch, null)
  watches.delete(senderId)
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
