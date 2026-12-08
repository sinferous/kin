// Kin: one Windows PowerShell helper reads the system media session and runs media commands.
// It starts when a window subscribes and stops when none is left or the app quits.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { app, webContents, type WebContents } from 'electron'
import scriptPath from '../../../../resources/kin/media-sessions.ps1?asset&asarUnpack'
import {
  KIN_MEDIA_CHANNELS,
  KIN_MEDIA_COMMANDS,
  type KinMediaCommand,
  type KinMediaState
} from '../../../shared/kin/kin-media-types'
import { isKinOwnMediaApp } from '../../../shared/kin/kin-tv-geometry'
import { readKinMediaMuted, setKinMediaMuted } from '../player/kin-tv-mirror'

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
  const ownMuted =
    line.kind === 'session' && isKinOwnMediaApp(line.app ?? '') ? readKinMediaMuted() : null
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
          // Kin's own pages: Windows cannot match Kin's app id to its audio, so ask the page.
          muted:
            ownMuted !== null ? ownMuted : line.muted === 1 ? true : line.muted === 0 ? false : null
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
  if (
    (command === 'mute' || command === 'unmute') &&
    state.kind === 'session' &&
    isKinOwnMediaApp(state.app) &&
    setKinMediaMuted(command === 'mute')
  ) {
    state = { ...state, muted: command === 'mute' }
    broadcast()
    return
  }
  if (helper && KIN_MEDIA_COMMANDS.includes(command)) {
    helper.stdin.write(`${command}\n`)
  }
}

app.once('will-quit', stopHelper)
