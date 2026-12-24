// Kin talk: starts the voice process when Kin is about to speak and ends it after a silence.
import path from 'node:path'
import { app, net, utilityProcess, type IpcMainInvokeEvent, type UtilityProcess } from 'electron'
import type {
  KinPiperReply,
  KinPiperRequest,
  KinPiperSound,
  KinPiperState
} from '../../../shared/kin/kin-piper-types'
import { getTrustedUIRendererWindow } from '../../ipc/ui'
import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../../worker-threads/worker-thread-entry-path'
import {
  installKinPiper,
  isKinPiperInstalled,
  KIN_PIPER_FILES,
  kinPiperPaths
} from './kin-piper-install'

/** The voice holds about 200 MB; it loads again in about a second. */
const SILENCE_MS = 60_000
const SENTENCE_MS = 15_000
const MAX_TEXT = 2000
const MEGABYTES = Math.round(KIN_PIPER_FILES.reduce((sum, file) => sum + file.bytes, 0) / 1e6)

let child: UtilityProcess | null = null
let silence: NodeJS.Timeout | null = null
let percent: number | null = null
let failure: string | undefined
let nextId = 1
const waiting = new Map<number, (sound: KinPiperSound | null) => void>()

const supported = (): boolean => process.platform === 'win32' && process.arch === 'x64'

function folder(): string {
  return path.join(app.getPath('userData'), 'kin', 'piper')
}

function end(): void {
  const old = child
  child = null
  if (silence) {
    clearTimeout(silence)
    silence = null
  }
  old?.kill()
  waiting.forEach((done) => done(null))
  waiting.clear()
}

function start(): UtilityProcess {
  if (silence) {
    clearTimeout(silence)
  }
  silence = setTimeout(end, SILENCE_MS)
  if (child) {
    return child
  }
  const own = utilityProcess.fork(
    resolveWorkerThreadEntryPath(currentWorkerEntryLayout(__dirname), 'kin-piper-worker-entry.js'),
    [],
    { serviceName: 'Kin voice', stdio: 'ignore' }
  )
  child = own
  own.on('message', (reply: KinPiperReply) => {
    waiting.get(reply.id)?.(reply.sound ?? null)
    waiting.delete(reply.id)
  })
  // Always followed by exit; unheard, it would throw in main.
  own.on('error', () => undefined)
  own.on('exit', (code) => {
    if (child === own) {
      console.warn(`[kin-voice] the voice process ended (${code})`)
      end()
    }
  })
  own.postMessage({ type: 'load', ...kinPiperPaths(folder()) } satisfies KinPiperRequest)
  return own
}

export async function getKinPiperState(): Promise<KinPiperState> {
  if (!supported()) {
    return { step: 'unsupported' }
  }
  if (percent !== null) {
    return { step: 'downloading', percent }
  }
  return (await isKinPiperInstalled(folder()))
    ? { step: 'ready' }
    : { step: 'missing', megabytes: MEGABYTES, ...(failure ? { error: failure } : {}) }
}

/** Ends when the voice is ready or the download failed. */
export async function installKinPiperVoice(): Promise<KinPiperState> {
  if (!supported() || percent !== null) {
    return getKinPiperState()
  }
  percent = 0
  failure = undefined
  end()
  try {
    await installKinPiper(
      folder(),
      (url, signal) => net.fetch(url, { signal }),
      (now) => {
        percent = now
      }
    )
  } catch (error) {
    console.warn('[kin-voice] could not get the voice:', error)
    failure = 'The download did not work. Check your internet connection and try again.'
  } finally {
    percent = null
  }
  return getKinPiperState()
}

/** Null when Piper cannot say it; the page then uses a Windows voice. */
export async function sayWithKinPiper(
  event: IpcMainInvokeEvent,
  text: unknown
): Promise<KinPiperSound | null> {
  if (
    event.sender !== getTrustedUIRendererWindow()?.webContents ||
    typeof text !== 'string' ||
    (await getKinPiperState()).step !== 'ready'
  ) {
    return null
  }
  return new Promise((resolve) => {
    const id = nextId++
    const timer = setTimeout(end, SENTENCE_MS)
    waiting.set(id, (sound) => {
      clearTimeout(timer)
      resolve(sound)
    })
    start().postMessage({
      type: 'say',
      id,
      text: text.slice(0, MAX_TEXT)
    } satisfies KinPiperRequest)
  })
}

/** Loads the voice while Kin still collects its line, so the first word comes at once. */
export async function warmKinPiper(): Promise<void> {
  if ((await getKinPiperState()).step === 'ready') {
    start()
  }
}

export function stopKinPiper(): void {
  end()
}
