// Kin voice: a small pill at the top of the screen, for when Kin Notch does not run.
// It never takes the focus or the mouse, and it is destroyed when it is not needed.
import { BrowserWindow, screen } from 'electron'
import type { KinVoiceState } from '../../../shared/kin/kin-voice-types'
import { KIN_VOICE_PILL_HTML } from './kin-voice-pill-html'

const WIDTH = 460
const HEIGHT = 110

let pill: BrowserWindow | null = null
let latest: KinVoiceState | null = null

function create(): BrowserWindow {
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const window = new BrowserWindow({
    x: Math.round(workArea.x + (workArea.width - WIDTH) / 2),
    y: workArea.y,
    width: WIDTH,
    height: HEIGHT,
    title: 'Kin voice',
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, partition: 'kin-voice-pill' }
  })
  window.setAlwaysOnTop(true, 'screen-saver')
  window.setIgnoreMouseEvents(true)
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.webContents.once('did-finish-load', () => {
    draw()
    if (!window.isDestroyed()) {
      window.showInactive()
    }
  })
  window.once('closed', () => {
    if (pill === window) {
      pill = null
    }
  })
  void window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(KIN_VOICE_PILL_HTML)}`)
  return window
}

function draw(): void {
  if (!pill || pill.isDestroyed() || !latest) {
    return
  }
  // The state is data: JSON inside a call, and the page only sets textContent with it.
  void pill.webContents
    .executeJavaScript(`window.show && window.show(${JSON.stringify(latest)})`)
    .catch(() => undefined)
}

export function showKinVoicePill(state: KinVoiceState): void {
  latest = state
  pill ??= create()
  if (!pill.webContents.isLoading()) {
    draw()
  }
}

export function hideKinVoicePill(): void {
  latest = null
  pill?.destroy()
  pill = null
}
