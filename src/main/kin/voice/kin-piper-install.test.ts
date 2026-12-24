import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  downloadKinPiperFile,
  installKinPiper,
  isKinPiperInstalled,
  kinPiperFiles
} from './kin-piper-install'

const body = 'the voice'
const file = {
  url: 'https://example.test/voice',
  bytes: body.length,
  sha256: createHash('sha256').update(body).digest('hex')
}
const answer = (text: string, status = 200) => vi.fn(async () => new Response(text, { status }))

let folder = ''
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'kin-piper-'))
})
afterEach(() => rm(folder, { recursive: true, force: true }))

describe('downloadKinPiperFile', () => {
  it('saves the known file and counts its bytes', async () => {
    const target = path.join(folder, 'file')
    let bytes = 0
    await downloadKinPiperFile(file, target, answer(body), (count) => {
      bytes += count
    })
    expect(await readFile(target, 'utf8')).toBe(body)
    expect(bytes).toBe(body.length)
  })

  it.each([
    ['a changed file', answer('the vOice')],
    ['a short file', answer('the')],
    ['a file that is too long', answer('the voice and more')],
    ['an error page', answer('not found', 404)]
  ])('refuses %s', async (_name, get) => {
    await expect(
      downloadKinPiperFile(file, path.join(folder, 'file'), get, () => {})
    ).rejects.toThrow()
  })
})

it('has an engine for Windows and for Apple Silicon only', () => {
  expect(kinPiperFiles('win32', 'x64')[0].url).toContain('win-x64')
  expect(kinPiperFiles('darwin', 'arm64')[0].url).toContain('darwin-arm64')
  expect(kinPiperFiles('darwin', 'x64')).toEqual([])
})

describe('installKinPiper', () => {
  it('leaves nothing behind when a download is wrong', async () => {
    const target = path.join(folder, 'piper')
    await expect(installKinPiper(target, answer('wrong'), () => {})).rejects.toThrow()
    expect(await isKinPiperInstalled(target)).toBe(false)
    await expect(readFile(path.join(`${target}.new`, 'download'))).rejects.toThrow('ENOENT')
  })
})
