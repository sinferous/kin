// Kin: copies the installer and checks the copy. What starts later is exactly what was checked,
// also when a new build replaces the installer in the meantime.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, open, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import type { KinRelease } from './kin-update-files'

export const KIN_INSTALLER_NOT_COMPLETE =
  'This installer is not complete. A build may still run. Try again in a few minutes.'

type Facts = Pick<KinRelease, 'size' | 'sha512'>

/** Gives the checksum of what it wrote. Empty: the installer changed, or it cannot be read now. */
async function copy(
  from: string,
  to: string,
  size: number,
  onPercent: (percent: number) => void
): Promise<string> {
  const hash = createHash('sha512')
  const source = createReadStream(from, { highWaterMark: 1024 * 1024 })
  let unreadable = false
  source.once('error', () => {
    unreadable = true
  })
  let copied = 0
  let percent = 0
  const out = await open(to, 'w')
  try {
    for await (const part of source) {
      copied += part.length
      if (copied > size) {
        return ''
      }
      hash.update(part)
      await out.writeFile(part)
      const next = Math.floor((copied / size) * 100)
      if (next > percent) {
        percent = next
        onPercent(percent)
      }
    }
    return copied === size ? hash.digest('hex') : ''
  } catch (error) {
    // A build that runs now can hold the file. A full disk is a different fault, so it goes on.
    if (unreadable) {
      return ''
    }
    throw error
  } finally {
    await out.close()
  }
}

export async function copyKinInstaller(
  from: string,
  to: string,
  release: Facts,
  onPercent: (percent: number) => void
): Promise<void> {
  const size = await stat(from).then(
    (facts) => facts.size,
    () => -1
  )
  let same = false
  if (size === release.size) {
    await mkdir(path.dirname(to), { recursive: true })
    try {
      same = (await copy(from, to, size, onPercent)) === release.sha512
    } finally {
      if (!same) {
        await rm(to, { force: true })
      }
    }
  }
  if (!same) {
    throw new Error(KIN_INSTALLER_NOT_COMPLETE)
  }
}
