// Kin: the Google app and sign-in live in one file encrypted by Windows (safeStorage, DPAPI),
// readable only by this Windows user.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app, safeStorage } from 'electron'
import type { KinGoogleApp } from './kin-google-auth'

export type KinGoogleSecrets = {
  version: 1
  app: KinGoogleApp
  refreshToken: string | null
  email: string | null
  /** What the user allowed, as Google lists it. Empty in a file from before Kin kept it. */
  scope: string
}

// The name is from the time when Kin only read the calendar. The sign-in of the user is in it.
const secretsPath = (): string => path.join(app.getPath('userData'), 'kin', 'google-calendar.bin')

export function canEncrypt(): boolean {
  return safeStorage.isEncryptionAvailable()
}

export function loadGoogleSecrets(): KinGoogleSecrets | null {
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
    const parsed = JSON.parse(safeStorage.decryptString(raw)) as KinGoogleSecrets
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
      email: typeof parsed.email === 'string' ? parsed.email : null,
      scope: typeof parsed.scope === 'string' ? parsed.scope : ''
    }
  } catch (error) {
    console.warn('[kin-google] could not read the saved sign-in:', (error as Error).message)
    return null
  }
}

export function saveGoogleSecrets(secrets: KinGoogleSecrets): void {
  if (!canEncrypt()) {
    throw new Error(
      'The encryption of the system is not available, so Kin will not save the sign-in.'
    )
  }
  const file = secretsPath()
  mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.tmp`
  writeFileSync(temp, safeStorage.encryptString(JSON.stringify(secrets)))
  renameSync(temp, file)
}

export function deleteGoogleSecrets(): void {
  rmSync(secretsPath(), { force: true })
}
