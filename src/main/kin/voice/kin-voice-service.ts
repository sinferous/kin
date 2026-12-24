// Kin voice: the system-wide key, Esc while Kin listens, and what the notch shows meanwhile.
// The recording and the words are in the page (src/renderer/src/kin/voice); speech is recognized
// on this PC by the dictation engine.
import { app, dialog, Notification, type IpcMainEvent, type WebContents } from 'electron'
import {
  isKinVoiceBusy,
  KIN_VOICE_CHANNELS,
  KIN_VOICE_IDLE,
  type KinVoiceAction,
  type KinVoicePhase,
  type KinVoiceSettings,
  type KinVoiceState,
  type KinVoiceStatus
} from '../../../shared/kin/kin-voice-types'
import { KIN_PIPER_VOICE } from '../../../shared/kin/kin-piper-types'
import { kinKeyLabelFor } from '../../../shared/kin/kin-key-label'
import { getTrustedUIRendererWindow } from '../../ipc/ui'
import { rendererPublicationThrottle } from '../../window/visibility/renderer-publication-throttle'
import { canKinNotify, isKinTestRun } from '../kin-test-run'
import { sendKinNotchVoice } from '../notch/kin-notch-feed'
import { stopKinPiper, warmKinPiper } from './kin-piper-service'
import { refreshKinVoiceNames } from './kin-voice-dictionary'
import { releaseGlobalKey, setGlobalKey } from './kin-voice-key'
import { hideKinVoicePill, showKinVoicePill } from './kin-voice-pill'
import {
  loadKinVoiceSettings,
  mergeKinVoiceSettings,
  saveKinVoiceSettings
} from './kin-voice-store'

const PHASES: readonly KinVoicePhase[] = [
  'idle',
  'listening',
  'finishing',
  'countdown',
  'sent',
  'held',
  'cancelled',
  'error'
]
const MAX_TEXT = 2000
/** The key starts the page's work; with no answer in this time, let the page sleep again. */
const NO_ANSWER_MS = 30_000

let settings: KinVoiceSettings | null = null
let keyReady = true
let readKeyReady = true
let names: string[] = []
let escHeld = false
let releaseAwake: (() => void) | null = null
let releaseTalking: (() => void) | null = null
let noAnswer: NodeJS.Timeout | null = null
let watched: WebContents | null = null

function send(action: KinVoiceAction): void {
  const window = getTrustedUIRendererWindow()
  if (!window || window.webContents.isDestroyed()) {
    return
  }
  window.webContents.send(KIN_VOICE_CHANNELS.action, action)
}

function ended(): void {
  show(KIN_VOICE_IDLE)
  releaseTalking?.()
  releaseTalking = null
}

function watch(contents: WebContents): void {
  if (watched !== contents) {
    watched = contents
    // A reload or crash ends the recording without a last word from the page.
    contents.on('render-process-gone', () => ended())
    contents.on('did-start-navigation', (event) => {
      if (event.isMainFrame && !event.isSameDocument) {
        ended()
      }
    })
  }
}

function onKey(): void {
  const window = getTrustedUIRendererWindow()
  if (!window) {
    return
  }
  watch(window.webContents)
  // A page behind other windows is slowed down; a recording must not be.
  releaseAwake ??= rendererPublicationThrottle.acquire(window.webContents)
  if (noAnswer) {
    clearTimeout(noAnswer)
  }
  noAnswer = setTimeout(() => show(KIN_VOICE_IDLE), NO_ANSWER_MS)
  // New notes since the last message: ready for this one or the next.
  void refreshNames()
  send('toggle')
}

function holdEsc(on: boolean): void {
  if (on === escHeld) {
    return
  }
  escHeld = on
  if (on) {
    escHeld = setGlobalKey('', 'Escape', () => send('cancel'))
  } else {
    releaseGlobalKey('Escape')
  }
}

function show(state: KinVoiceState): void {
  if (noAnswer) {
    clearTimeout(noAnswer)
    noAnswer = null
  }
  holdEsc(isKinVoiceBusy(state.phase))
  if (state.phase === 'idle') {
    releaseAwake?.()
    releaseAwake = null
  }
  if (sendKinNotchVoice(state) || state.phase === 'idle') {
    hideKinVoicePill()
  } else {
    showKinVoicePill(state)
  }
}

/** From the page only; anything else is ignored. */
export function onKinVoiceState(event: IpcMainEvent, state: unknown): void {
  const s = state as Partial<KinVoiceState> | null
  if (
    event.sender !== getTrustedUIRendererWindow()?.webContents ||
    !s ||
    !PHASES.includes(s.phase as KinVoicePhase)
  ) {
    return
  }
  show({
    phase: s.phase as KinVoicePhase,
    chat: String(s.chat ?? '').slice(0, 100),
    // The last words matter: what is said now.
    text: String(s.text ?? '').slice(-MAX_TEXT),
    ...(typeof s.ms === 'number' && Number.isFinite(s.ms) ? { ms: s.ms } : {})
  })
}

/** From the page only: Kin starts or stops speaking. */
export function onKinVoiceTalking(event: IpcMainEvent, on: unknown): void {
  if (event.sender !== getTrustedUIRendererWindow()?.webContents) {
    return
  }
  if (on === true) {
    watch(event.sender)
    releaseTalking ??= rendererPublicationThrottle.acquire(event.sender)
    if (settings?.voice === KIN_PIPER_VOICE) {
      void warmKinPiper()
    }
  } else {
    releaseTalking?.()
    releaseTalking = null
  }
}

async function refreshNames(): Promise<void> {
  names = await refreshKinVoiceNames(settings?.nameFolders ?? [])
}

function status(): KinVoiceStatus {
  return { settings: settings ?? loadKinVoiceSettings(), keyReady, readKeyReady, names }
}

export function getKinVoiceStatus(): KinVoiceStatus {
  return status()
}

export async function changeKinVoice(change: unknown): Promise<KinVoiceStatus> {
  const before = settings ?? loadKinVoiceSettings()
  settings = mergeKinVoiceSettings(before, change)
  if (settings.key !== before.key) {
    keyReady = setGlobalKey(before.key, settings.key, onKey)
  }
  if (settings.readKey !== before.readKey) {
    readKeyReady = setGlobalKey(before.readKey, settings.readKey, () => send('read'))
  }
  await refreshNames()
  saveKinVoiceSettings(settings)
  return status()
}

export async function pickKinVoiceFolder(): Promise<KinVoiceStatus> {
  const window = getTrustedUIRendererWindow()
  const options = { properties: ['openDirectory' as const, 'multiSelections' as const] }
  const picked = await (window
    ? dialog.showOpenDialog(window, options)
    : dialog.showOpenDialog(options))
  return picked.canceled
    ? status()
    : changeKinVoice({ nameFolders: [...status().settings.nameFolders, ...picked.filePaths] })
}

/** Call once when the app is ready. */
export function startKinVoice(): void {
  settings = loadKinVoiceSettings()
  if (!isKinTestRun()) {
    keyReady = setGlobalKey('', settings.key, onKey)
    readKeyReady = setGlobalKey('', settings.readKey, () => send('read'))
  }
  // Kin from its source code runs beside the installed Kin, which has the key: nothing to repair.
  if (!keyReady && app.isPackaged && canKinNotify()) {
    new Notification({
      title: 'Kin voice key is taken',
      body: `Another app uses ${kinKeyLabelFor(settings.key, process.platform)}. Pick a different key in Settings, Voice.`
    }).show()
  }
  void refreshNames()
  app.once('will-quit', () => {
    releaseGlobalKey(settings?.key ?? '')
    releaseGlobalKey(settings?.readKey ?? '')
    holdEsc(false)
    hideKinVoicePill()
    stopKinPiper()
  })
}
