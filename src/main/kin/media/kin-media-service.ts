// Kin: one Windows PowerShell helper reads the system media session and runs media commands.
// It starts when a window subscribes and stops when none is left or the app quits.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import {
  app,
  desktopCapturer,
  webContents,
  type DesktopCapturerSource,
  type Session,
  type WebContents
} from 'electron'
import scriptPath from '../../../../resources/kin/media-sessions.ps1?asset&asarUnpack'
import {
  KIN_MEDIA_CHANNELS,
  KIN_MEDIA_COMMANDS,
  type KinMediaCommand,
  type KinMediaState
} from '../../../shared/kin/kin-media-types'

const RESTART_DELAY_MS = 5000
const MAX_LINE_BYTES = 2 * 1024 * 1024

let helper: ChildProcessWithoutNullStreams | null = null
let restartTimer: NodeJS.Timeout | null = null
let state: KinMediaState = process.platform === 'win32' ? { kind: 'none' } : { kind: 'unsupported' }
let cover: { key: string; dataUrl: string } | null = null
const subscribers = new Set<number>()

function broadcast(): void {
  for (const id of subscribers) {
    const target: WebContents | undefined = webContents.fromId(id)
    if (!target || target.isDestroyed()) {
      subscribers.delete(id)
      continue
    }
    target.send(KIN_MEDIA_CHANNELS.update, state)
  }
  if (subscribers.size === 0) {
    stopHelper()
  }
}

type HelperLine =
  | { kind: 'none' }
  | { kind: 'error'; message?: string }
  | { kind: 'thumb'; thumbKey: string; dataUrl: string }
  | {
      kind: 'session'
      app?: string
      title?: string
      artist?: string
      album?: string
      status?: string
      canNext?: boolean
      canPrevious?: boolean
      canToggle?: boolean
      positionMs?: number
      durationMs?: number
      updatedAt?: number
      thumbKey?: string
      /** 1 muted, 0 not, -1 no audio stream. */
      muted?: number
    }

function handleLine(raw: string): void {
  let line: HelperLine
  try {
    line = JSON.parse(raw) as HelperLine
  } catch {
    return
  }
  if (line.kind === 'thumb') {
    cover = { key: line.thumbKey, dataUrl: line.dataUrl }
    return
  }
  if (line.kind === 'error') {
    return
  }
  state =
    line.kind === 'none'
      ? { kind: 'none' }
      : {
          kind: 'session',
          app: line.app ?? '',
          title: line.title ?? '',
          artist: line.artist ?? '',
          album: line.album ?? '',
          status: line.status ?? '',
          canNext: line.canNext === true,
          canPrevious: line.canPrevious === true,
          canToggle: line.canToggle === true,
          positionMs: line.positionMs ?? 0,
          durationMs: line.durationMs ?? 0,
          updatedAt: line.updatedAt ?? Date.now(),
          coverDataUrl: cover && cover.key === line.thumbKey ? cover.dataUrl : null,
          muted: line.muted === 1 ? true : line.muted === 0 ? false : null
        }
  broadcast()
}

function startHelper(): void {
  if (helper || process.platform !== 'win32') {
    return
  }
  // Windows PowerShell 5.1: PowerShell 7 cannot load the WinRT media types.
  const child = spawn(
    'powershell.exe',
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
    { windowsHide: true }
  )
  helper = child
  let buffer = ''
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk: string) => {
    buffer += chunk
    if (buffer.length > MAX_LINE_BYTES) {
      buffer = ''
      return
    }
    let index = buffer.indexOf('\n')
    while (index >= 0) {
      const line = buffer.slice(0, index).trim()
      buffer = buffer.slice(index + 1)
      if (line) {
        handleLine(line)
      }
      index = buffer.indexOf('\n')
    }
  })
  child.stderr.on('data', () => {})
  child.on('exit', () => {
    if (helper === child) {
      helper = null
    }
    // Keep the bar honest after a crash, then try again while windows still listen.
    if (subscribers.size > 0 && !restartTimer) {
      restartTimer = setTimeout(() => {
        restartTimer = null
        if (subscribers.size > 0) {
          startHelper()
        }
      }, RESTART_DELAY_MS)
    }
  })
}

function stopHelper(): void {
  if (restartTimer) {
    clearTimeout(restartTimer)
    restartTimer = null
  }
  const child = helper
  helper = null
  if (child) {
    // Closing stdin ends the helper's loop; kill covers a stuck WinRT call.
    child.stdin.end()
    setTimeout(() => {
      if (child.exitCode === null) {
        child.kill()
      }
    }, 1500)
  }
}

export function subscribeKinMedia(sender: WebContents): KinMediaState {
  if (!subscribers.has(sender.id)) {
    subscribers.add(sender.id)
    sender.once('destroyed', () => {
      subscribers.delete(sender.id)
      if (subscribers.size === 0) {
        stopHelper()
      }
    })
  }
  startHelper()
  return state
}

export function unsubscribeKinMedia(sender: WebContents): void {
  subscribers.delete(sender.id)
  if (subscribers.size === 0) {
    stopHelper()
  }
}

export function runKinMediaCommand(command: KinMediaCommand): void {
  if (helper && KIN_MEDIA_COMMANDS.includes(command)) {
    helper.stdin.write(`${command}\n`)
  }
}

function normalizeTitle(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim()
}

/** The window the mini TV may capture next; handed out once, shortly after it is found. */
let pendingVideo: { source: DesktopCapturerSource; senderId: number; expiresAt: number } | null =
  null
const PENDING_VIDEO_MS = 5000
const sessionsWithHandler = new WeakSet<Session>()

/**
 * Electron allows window capture only through the display-media handler. It answers only Kin's
 * own request for the window just found (same page, within 5 s); anything else is refused.
 */
function ensureDisplayMediaHandler(sender: WebContents): void {
  const session = sender.session
  if (sessionsWithHandler.has(session)) {
    return
  }
  sessionsWithHandler.add(session)
  session.setDisplayMediaRequestHandler((request, callback) => {
    const pending = pendingVideo
    pendingVideo = null
    const requester = request.frame ? webContents.fromFrame(request.frame) : undefined
    if (
      !pending ||
      pending.expiresAt < Date.now() ||
      !requester ||
      requester.id !== pending.senderId ||
      // Only the app page itself, never a frame inside it (plugin panels share this page).
      request.frame?.parent !== null ||
      request.audioRequested
    ) {
      callback({})
      return
    }
    callback({ video: pending.source })
  })
}

/**
 * The window showing the playing video: its title holds the media title (a browser tab shows
 * "<video> - YouTube - Google Chrome"), or it is the YouTube app window itself. Only a window
 * whose title matches is returned, so another tab or app is never captured. A minimized window
 * is not listed by Windows, so the mini TV falls back to the thumbnail then.
 */
export async function findKinVideoWindow(sender: WebContents, title: string): Promise<boolean> {
  if (process.platform !== 'win32' || typeof title !== 'string') {
    return false
  }
  const source = await matchVideoWindow(title)
  if (!source) {
    return false
  }
  ensureDisplayMediaHandler(sender)
  pendingVideo = { source, senderId: sender.id, expiresAt: Date.now() + PENDING_VIDEO_MS }
  return true
}

async function matchVideoWindow(title: string): Promise<DesktopCapturerSource | null> {
  const wanted = normalizeTitle(title).slice(0, 60)
  const sources = await desktopCapturer.getSources({
    types: ['window'],
    thumbnailSize: { width: 0, height: 0 },
    fetchWindowIcons: false
  })
  if (wanted) {
    const byTitle = sources.find((source) => normalizeTitle(source.name).includes(wanted))
    if (byTitle) {
      return byTitle
    }
  }
  const apps = sources.filter((source) => normalizeTitle(source.name) === 'youtube')
  return apps.length === 1 ? apps[0] : null
}

app.once('will-quit', stopHelper)
