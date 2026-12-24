import { app } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Service from './kin-voice-service'
import { KIN_VOICE_DEFAULTS, type KinVoiceState } from '../../../shared/kin/kin-voice-types'

const mocks = vi.hoisted(() => ({
  keys: new Map<string, () => void>(),
  taken: new Set<string>(),
  sent: [] as unknown[][],
  leases: 0,
  notch: true,
  pill: [] as string[],
  saved: [] as unknown[],
  toasts: [] as { body: string }[]
}))
const contents = vi.hoisted(() => ({
  isDestroyed: () => false,
  on: () => {},
  send: (...args: unknown[]) => void mocks.sent.push(args)
}))
vi.mock('./kin-piper-service', () => ({ stopKinPiper: vi.fn(), warmKinPiper: vi.fn() }))
vi.mock('electron', () => ({
  app: { once: () => {}, isPackaged: true },
  dialog: {},
  Notification: Object.assign(
    vi.fn(function (toast: { body: string }) {
      return { show: () => void mocks.toasts.push(toast) }
    }),
    { isSupported: () => true }
  ),
  globalShortcut: {
    register: (key: string, press: () => void) =>
      mocks.taken.has(key) ? false : Boolean(mocks.keys.set(key, press)),
    unregister: (key: string) => mocks.keys.delete(key)
  }
}))
vi.mock('../../ipc/ui', () => ({ getTrustedUIRendererWindow: () => ({ webContents: contents }) }))
vi.mock('../../window/visibility/renderer-publication-throttle', () => ({
  rendererPublicationThrottle: {
    acquire: () => {
      mocks.leases += 1
      return () => (mocks.leases -= 1)
    }
  }
}))
vi.mock('../notch/kin-notch-feed', () => ({ sendKinNotchVoice: () => mocks.notch }))
vi.mock('./kin-voice-dictionary', () => ({ refreshKinVoiceNames: async () => ['Zorvane'] }))
vi.mock('./kin-voice-pill', () => ({
  showKinVoicePill: (state: KinVoiceState) => mocks.pill.push(state.phase),
  hideKinVoicePill: () => mocks.pill.push('hidden')
}))
vi.mock('./kin-voice-store', async (original) => ({
  ...(await original<object>()),
  loadKinVoiceSettings: () => KIN_VOICE_DEFAULTS,
  saveKinVoiceSettings: (settings: unknown) => mocks.saved.push(settings)
}))

const { key, readKey } = KIN_VOICE_DEFAULTS
let service: typeof Service
const event = { sender: contents } as never
const state = (phase: string) => ({ phase, chat: 'Site', text: '' })

beforeEach(async () => {
  vi.resetModules()
  mocks.keys.clear()
  mocks.taken.clear()
  mocks.toasts.length =
    mocks.sent.length =
    mocks.pill.length =
    mocks.saved.length =
    mocks.leases =
      0
  mocks.notch = true
  service = await import('./kin-voice-service')
})

describe('voice keys', () => {
  it('sends the press of each key to the page', () => {
    service.startKinVoice()
    mocks.keys.get(key)?.()
    mocks.keys.get(readKey)?.()
    expect(mocks.sent.map((args) => args[1])).toEqual(['toggle', 'read'])
  })

  it('has Esc only while Kin listens', () => {
    service.startKinVoice()
    expect(mocks.keys.has('Escape')).toBe(false)
    service.onKinVoiceState(event, state('listening'))
    mocks.keys.get('Escape')?.()
    expect(mocks.sent.at(-1)?.[1]).toBe('cancel')
    service.onKinVoiceState(event, state('sent'))
    expect(mocks.keys.has('Escape')).toBe(false)
  })

  it('says when another app has a key', () => {
    mocks.taken.add(readKey)
    service.startKinVoice()
    expect(service.getKinVoiceStatus()).toMatchObject({ keyReady: true, readKeyReady: false })
  })

  it('warns once, with the key as on the keyboard', () => {
    mocks.taken.add(key)
    service.startKinVoice()
    expect(mocks.toasts).toHaveLength(1)
    expect(mocks.toasts[0].body).toMatch(/uses Ctrl\+Shift\+Space\./)
  })

  describe('in a screen test', () => {
    beforeEach(() => {
      Object.assign(app, { isPackaged: false })
      vi.stubEnv('ORCA_E2E_USER_DATA_DIR', 'test')
    })
    afterEach(() => {
      Object.assign(app, { isPackaged: true })
      vi.unstubAllEnvs()
    })

    it('leaves the keys to the installed Kin, and shows no pop-up', () => {
      mocks.taken.add(key)
      service.startKinVoice()
      expect(mocks.keys.size).toBe(0)
      expect(mocks.toasts).toEqual([])
    })
  })

  it('changes a key at once, and keeps the other', async () => {
    service.startKinVoice()
    const status = await service.changeKinVoice({ key: 'Alt+K' })
    expect([...mocks.keys.keys()].sort()).toEqual(['Alt+K', readKey].sort())
    expect(status.settings.key).toBe('Alt+K')
    expect(mocks.saved).toHaveLength(1)
    await service.changeKinVoice({ readKey: '' })
    expect([...mocks.keys.keys()]).toEqual(['Alt+K'])
  })
})

describe('while Kin listens or speaks', () => {
  it('keeps the page awake, and lets it sleep after', () => {
    service.startKinVoice()
    mocks.keys.get(key)?.()
    service.onKinVoiceTalking(event, true)
    service.onKinVoiceTalking(event, true)
    expect(mocks.leases).toBe(2)
    service.onKinVoiceTalking(event, false)
    service.onKinVoiceState(event, state('idle'))
    expect(mocks.leases).toBe(0)
  })

  it("shows Kin's own pill only when no notch listens", () => {
    service.onKinVoiceState(event, state('listening'))
    mocks.notch = false
    service.onKinVoiceState(event, state('listening'))
    service.onKinVoiceState(event, state('idle'))
    expect(mocks.pill).toEqual(['hidden', 'listening', 'hidden'])
  })

  it('listens to its own page only', () => {
    const other = { sender: {} } as never
    service.onKinVoiceState(other, state('listening'))
    service.onKinVoiceTalking(other, true)
    service.onKinVoiceState(event, state('nonsense'))
    expect(mocks.pill).toEqual([])
    expect(mocks.leases).toBe(0)
  })
})
