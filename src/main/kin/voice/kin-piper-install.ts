// Kin talk: gets Piper on this PC. The engine and the voice are not part of Kin or its installer:
// the person starts the download in Settings, and only files with the known checksum are used.
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { mkdir, open, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'

export type KinPiperFile = { url: string; bytes: number; sha256: string }

/** Version 1.13.8: later engines have no Piper support. */
export const KIN_PIPER_FILES: readonly KinPiperFile[] = [
  {
    url: 'https://registry.npmjs.org/sherpa-onnx-win-x64/-/sherpa-onnx-win-x64-1.13.8.tgz',
    bytes: 8_894_875,
    sha256: 'fe522f02a5c113c2567a43982107ef41ae517f9a431931e90731e7e4d4341073'
  },
  {
    url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-hfc_female-medium.tar.bz2',
    bytes: 67_228_166,
    sha256: '3fffdceb0c65bd9415a085d09c3cb88cc82f9d74a6ca453f8ce7fc5eaee81ff8'
  }
]

const VOICE = 'vits-piper-en_US-hfc_female-medium'
const NO_DATA_MS = 30_000

export function kinPiperPaths(folder: string): {
  engine: string
  model: string
  tokens: string
  dataDir: string
} {
  return {
    engine: path.join(folder, 'package', 'sherpa-onnx.node'),
    model: path.join(folder, VOICE, 'en_US-hfc_female-medium.onnx'),
    tokens: path.join(folder, VOICE, 'tokens.txt'),
    dataDir: path.join(folder, VOICE, 'espeak-ng-data')
  }
}

export async function isKinPiperInstalled(folder: string): Promise<boolean> {
  try {
    await Promise.all(Object.values(kinPiperPaths(folder)).map((file) => stat(file)))
    return true
  } catch {
    return false
  }
}

/** Fails when the file is not exactly the known one. */
export async function downloadKinPiperFile(
  file: KinPiperFile,
  target: string,
  get: (url: string, signal: AbortSignal) => Promise<Response>,
  onBytes: (count: number) => void
): Promise<void> {
  const abort = new AbortController()
  let idle = setTimeout(() => abort.abort(), NO_DATA_MS)
  const out = await open(target, 'w')
  try {
    const response = await get(file.url, abort.signal)
    if (!response.ok || !response.body) {
      throw new Error(`The download failed (${response.status}).`)
    }
    const hash = createHash('sha256')
    let received = 0
    const reader = response.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      clearTimeout(idle)
      idle = setTimeout(() => abort.abort(), NO_DATA_MS)
      received += value.byteLength
      if (received > file.bytes) {
        abort.abort()
        throw new Error('The downloaded file is not the expected one.')
      }
      hash.update(value)
      await out.writeFile(value)
      onBytes(value.byteLength)
    }
    if (received !== file.bytes || hash.digest('hex') !== file.sha256) {
      throw new Error('The downloaded file is not the expected one.')
    }
  } finally {
    clearTimeout(idle)
    await out.close()
  }
}

/** Windows has its own tar, which also opens bz2; a different tar in PATH may not. */
async function unpack(archive: string, folder: string): Promise<void> {
  const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
  await promisify(execFile)(tar, ['-xf', archive, '-C', folder], {
    windowsHide: true,
    timeout: 120_000
  })
}

/** All or nothing: the folder gets its real name only when everything is in it. */
export async function installKinPiper(
  folder: string,
  get: (url: string, signal: AbortSignal) => Promise<Response>,
  onPercent: (percent: number) => void
): Promise<void> {
  const staging = `${folder}.new`
  await rm(staging, { recursive: true, force: true })
  await mkdir(staging, { recursive: true })
  try {
    const total = KIN_PIPER_FILES.reduce((sum, file) => sum + file.bytes, 0)
    let received = 0
    for (const file of KIN_PIPER_FILES) {
      const archive = path.join(staging, 'download')
      await downloadKinPiperFile(file, archive, get, (count) => {
        received += count
        onPercent(Math.floor((received / total) * 100))
      })
      await unpack(archive, staging)
      await rm(archive)
    }
    if (!(await isKinPiperInstalled(staging))) {
      throw new Error('The download has missing files.')
    }
    await rm(folder, { recursive: true, force: true })
    await rename(staging, folder)
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}
