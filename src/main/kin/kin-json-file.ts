// Kin: small JSON files in the profile folder (userData/kin).
// Writes go to a temp file first, then replace the old file, so a crash never leaves half a file.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'

function filePath(name: string): string {
  return path.join(app.getPath('userData'), 'kin', name)
}

/** Null when the file is not there or cannot be read. The caller checks what is in it. */
export function readKinJson(name: string): unknown {
  try {
    return JSON.parse(readFileSync(filePath(name), 'utf8')) as unknown
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.warn(`[kin] could not read ${name}:`, error)
    }
    return null
  }
}

export function writeKinJson(name: string, body: object): void {
  const target = filePath(name)
  mkdirSync(path.dirname(target), { recursive: true })
  const temp = `${target}.tmp`
  writeFileSync(temp, JSON.stringify({ version: 1, ...body }, null, 2), 'utf8')
  renameSync(temp, target)
}
