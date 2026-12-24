import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { KIN_VOICE_DEFAULTS } from '../../../shared/kin/kin-voice-types'

const dir = mkdtempSync(path.join(tmpdir(), 'kin-voice-'))
vi.mock('electron', () => ({ app: { getPath: () => dir } }))
const { loadKinVoiceSettings, mergeKinVoiceSettings, saveKinVoiceSettings } =
  await import('./kin-voice-store')

const file = path.join(dir, 'kin', 'voice.json')
beforeEach(() => rmSync(path.join(dir, 'kin'), { recursive: true, force: true }))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('voice settings', () => {
  it('starts with the defaults, and they name no folder', () => {
    expect(loadKinVoiceSettings()).toEqual(KIN_VOICE_DEFAULTS)
    expect(KIN_VOICE_DEFAULTS.nameFolders).toEqual([])
  })

  it('keeps what was saved', () => {
    const settings = { ...KIN_VOICE_DEFAULTS, key: 'Alt+K', muted: true, nameFolders: ['X:/notes'] }
    saveKinVoiceSettings(settings)
    expect(loadKinVoiceSettings()).toEqual(settings)
  })

  it('takes a file from before Kin could speak', () => {
    saveKinVoiceSettings(KIN_VOICE_DEFAULTS)
    writeFileSync(file, JSON.stringify({ key: 'Alt+K', autoSend: false, nameFolders: [] }))
    expect(loadKinVoiceSettings()).toEqual({ ...KIN_VOICE_DEFAULTS, key: 'Alt+K', autoSend: false })
  })

  it('goes back to the defaults when the file is broken', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    saveKinVoiceSettings(KIN_VOICE_DEFAULTS)
    writeFileSync(file, '{ broken')
    expect(loadKinVoiceSettings()).toEqual(KIN_VOICE_DEFAULTS)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('ignores wrong types, unknown fields and double folders', () => {
    const merged = mergeKinVoiceSettings(KIN_VOICE_DEFAULTS, {
      key: 5,
      autoSend: 'yes',
      muted: 1,
      voice: null,
      nameFolders: ['A', 'A', 7, 'B'],
      extra: true
    })
    expect(merged).toEqual({ ...KIN_VOICE_DEFAULTS, nameFolders: ['A', 'B'] })
    saveKinVoiceSettings(merged)
    expect(readFileSync(file, 'utf8')).not.toContain('extra')
  })
})
