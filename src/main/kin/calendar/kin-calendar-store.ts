// Kin calendar: the Google app and sign-in live in one file encrypted by Windows (safeStorage, DPAPI),
// readable only by this Windows user. Which alerts already showed is kept in a plain file (no secrets).
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app, safeStorage } from 'electron'
import type { KinGoogleApp } from './kin-calendar-auth'

export type KinCalendarSecrets = {
  version: 1
  app: KinGoogleApp
  refreshToken: string | null
  email: string | null
}

const folder = (): string => path.join(app.getPath('userData'), 'kin')
const secretsPath = (): string => path.join(folder(), 'google-calendar.bin')
const firedPath = (): string => path.join(folder(), 'calendar-alerts.json')

function writeAtomic(file: string, data: string | Buffer): void {
  mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.tmp`
  writeFileSync(temp, data)
  renameSync(temp, file)
}

export function canEncrypt(): boolean {
  return safeStorage.isEncryptionAvailable()
}

export function loadCalendarSecrets(): KinCalendarSecrets | null {
  if (!canEncrypt()) {
    return null
  }
  let raw: Buffer
  try {
    raw = readFileSync(secretsPath())
  } catch {
    return null
  }
  try {
    const parsed = JSON.parse(safeStorage.decryptString(raw)) as KinCalendarSecrets
    if (
      parsed?.version !== 1 ||
      typeof parsed.app?.clientId !== 'string' ||
      typeof parsed.app?.clientSecret !== 'string'
    ) {
      return null
    }
    return {
      version: 1,
      app: { clientId: parsed.app.clientId, clientSecret: parsed.app.clientSecret },
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : null,
      email: typeof parsed.email === 'string' ? parsed.email : null
    }
  } catch (error) {
    console.warn('[kin-calendar] could not read the saved sign-in:', (error as Error).message)
    return null
  }
}

export function saveCalendarSecrets(secrets: KinCalendarSecrets): void {
  if (!canEncrypt()) {
    throw new Error('Windows encryption is not available, so Kin will not save the sign-in.')
  }
  writeAtomic(secretsPath(), safeStorage.encryptString(JSON.stringify(secrets)))
}

export function deleteCalendarSecrets(): void {
  rmSync(secretsPath(), { force: true })
}

export function loadFiredAlerts(): string[] {
  try {
    const parsed = JSON.parse(readFileSync(firedPath(), 'utf8')) as { fired?: unknown }
    return Array.isArray(parsed.fired) ? parsed.fired.filter((k) => typeof k === 'string') : []
  } catch {
    return []
  }
}

export function saveFiredAlerts(keys: readonly string[]): void {
  try {
    writeAtomic(firedPath(), JSON.stringify({ fired: keys }))
  } catch (error) {
    console.warn('[kin-calendar] could not save shown alerts:', error)
  }
}
