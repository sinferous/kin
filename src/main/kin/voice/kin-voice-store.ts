// Kin voice settings: one JSON file in the profile folder (userData/kin/voice.json).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import { MAX_CALL_ME } from '../../../shared/kin/kin-talk-lines'
import { KIN_VOICE_DEFAULTS, type KinVoiceSettings } from '../../../shared/kin/kin-voice-types'

const MAX_FOLDERS = 10

function filePath(): string {
  return path.join(app.getPath('userData'), 'kin', 'voice.json')
}

/** Known fields with the right type only; the rest keeps its value from `base`. */
export function mergeKinVoiceSettings(base: KinVoiceSettings, change: unknown): KinVoiceSettings {
  const c = (typeof change === 'object' && change !== null ? change : {}) as Record<string, unknown>
  return {
    key: typeof c.key === 'string' ? c.key.slice(0, 100) : base.key,
    autoSend: typeof c.autoSend === 'boolean' ? c.autoSend : base.autoSend,
    nameFolders: Array.isArray(c.nameFolders)
      ? [...new Set(c.nameFolders.filter((f): f is string => typeof f === 'string'))].slice(
          0,
          MAX_FOLDERS
        )
      : base.nameFolders,
    muted: typeof c.muted === 'boolean' ? c.muted : base.muted,
    readKey: typeof c.readKey === 'string' ? c.readKey.slice(0, 100) : base.readKey,
    voice: typeof c.voice === 'string' ? c.voice.slice(0, 200) : base.voice,
    callMe:
      typeof c.callMe === 'string'
        ? c.callMe.replace(/\s+/g, ' ').trim().slice(0, MAX_CALL_ME)
        : base.callMe
  }
}

export function loadKinVoiceSettings(): KinVoiceSettings {
  try {
    return mergeKinVoiceSettings(KIN_VOICE_DEFAULTS, JSON.parse(readFileSync(filePath(), 'utf8')))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn('[kin-voice] could not read the settings file:', error)
    }
    return KIN_VOICE_DEFAULTS
  }
}

export function saveKinVoiceSettings(settings: KinVoiceSettings): void {
  const target = filePath()
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(`${target}.tmp`, JSON.stringify(settings, null, 2), 'utf8')
  renameSync(`${target}.tmp`, target)
}
