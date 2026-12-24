import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { KinUpdateState } from '../../../shared/kin/kin-update-types'
import { KIN_INSTALLER_NOT_COMPLETE } from './kin-update-copy'
import { KinUpdater, type KinUpdaterOptions } from './kin-updater'

const BUILT = 1_785_000_000_000
const INSTALLER = Buffer.alloc(3 * 1024 * 1024, 'stand-in')

describe('KinUpdater', () => {
  let root: string
  let folder: string
  let copy: string
  let states: KinUpdateState[]

  /** A build as the build script leaves it. `part` changes what its facts say. */
  function build(builtAt: number, part: object = {}, target = folder): void {
    mkdirSync(target, { recursive: true })
    writeFileSync(path.join(target, 'Kin-Setup.exe'), INSTALLER)
    const facts = {
      builtAt,
      commit: 'abc123',
      file: 'Kin-Setup.exe',
      size: INSTALLER.length,
      sha512: createHash('sha512').update(INSTALLER).digest('hex'),
      changes: [
        { at: BUILT + 2000, kind: 'new', text: 'Tasks in Today' },
        { at: BUILT + 1000, kind: 'fix', text: 'Night queue' },
        { at: BUILT - 1000, kind: 'new', text: 'New logo' }
      ],
      ...part
    }
    writeFileSync(path.join(target, 'Kin-Setup.json'), JSON.stringify(facts))
  }

  function updater(part: Partial<KinUpdaterOptions> = {}): KinUpdater {
    return new KinUpdater({
      own: { builtAt: BUILT, commit: 'old', folder },
      supported: true,
      folder: null,
      copy,
      onState: (state) => states.push(state),
      ...part
    })
  }

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'kin-updater-'))
    folder = path.join(root, 'dist')
    copy = path.join(root, 'profile', 'update', 'Kin-Setup.exe')
    states = []
  })

  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('finds a newer build, and shows only what this Kin does not have', async () => {
    build(BUILT + 5000)
    const kin = updater()
    await kin.look()
    expect(kin.getState()).toMatchObject({
      found: 'newer',
      next: {
        builtAt: BUILT + 5000,
        commit: 'abc123',
        changes: [{ text: 'Tasks in Today' }, { text: 'Night queue' }]
      }
    })
    expect(states).toHaveLength(1)
  })

  it('says what it found when there is nothing new', async () => {
    const kin = updater()
    const found = async (): Promise<string> => {
      await kin.look()
      return kin.getState().found
    }
    expect(await found()).toBe('no-folder')
    mkdirSync(folder)
    expect(await found()).toBe('no-installer')
    build(BUILT)
    expect(await found()).toBe('same')
    build(BUILT + 1)
    expect(await found()).toBe('newer')
    // A new build removes the facts of the last one while it runs.
    rmSync(path.join(folder, 'Kin-Setup.json'))
    expect(await found()).toBe('no-installer')
    expect(kin.getState().next).toBeNull()
  })

  it('takes no facts that point out of the folder, and no damaged facts', async () => {
    const kin = updater()
    for (const part of [
      { file: '../Other.exe' },
      { file: 'C:\\Windows\\notepad.exe' },
      { file: 'Kin-Setup.cmd' },
      { sha512: 'short' }
    ]) {
      build(BUILT + 5000, part)
      await kin.look()
      expect(kin.getState().found).toBe('no-installer')
    }
    writeFileSync(path.join(folder, 'Kin-Setup.json'), '{ "builtAt": 17')
    await kin.look()
    expect(kin.getState().next).toBeNull()
  })

  it('looks only where it may', async () => {
    build(BUILT + 5000)
    for (const part of [{ own: null }, { supported: false }, { folder: '' }]) {
      const kin = updater(part)
      await kin.look()
      expect(kin.getState()).toMatchObject({ found: 'unknown', next: null })
    }
    expect(states).toHaveLength(0)
  })

  it('goes to another folder, and drops the answer for the old one', async () => {
    const other = path.join(root, 'other')
    build(BUILT + 5000)
    build(BUILT + 9000, {}, other)
    const kin = updater()
    const first = kin.look()
    await kin.setFolder(other)
    await first
    expect(kin.getState()).toMatchObject({ folder: other, next: { builtAt: BUILT + 9000 } })
    expect(states.some((state) => state.next?.builtAt === BUILT + 5000)).toBe(false)
    await kin.setFolder('')
    expect(kin.getState()).toMatchObject({ folder: '', found: 'unknown', next: null })
    await kin.setFolder(null)
    expect(kin.getState()).toMatchObject({ folder, next: { builtAt: BUILT + 5000 } })
  })

  it('makes a checked copy and gives it once', async () => {
    build(BUILT + 5000)
    const kin = updater()
    expect(await kin.prepare()).toBe(true)
    expect(kin.getState()).toMatchObject({ step: 'ready', percent: 100, error: '' })
    const percents = states.filter((s) => s.step === 'checking').map((s) => s.percent)
    expect(percents).toEqual([...percents].sort((a, b) => a - b))
    expect(percents.length).toBeGreaterThan(2)
    expect(readFileSync(copy).equals(INSTALLER)).toBe(true)
    expect(kin.takePrepared()).toEqual({ file: copy, builtAt: BUILT + 5000 })
    expect(kin.takePrepared()).toBeNull()
  })

  it('refuses an installer that is not complete, and takes it when it is', async () => {
    build(BUILT + 5000)
    const kin = updater()
    const file = path.join(folder, 'Kin-Setup.exe')
    const wrong = Buffer.from(INSTALLER)
    wrong[wrong.length - 1] ^= 1
    for (const bytes of [INSTALLER.subarray(0, 1000), Buffer.concat([INSTALLER, wrong]), wrong]) {
      writeFileSync(file, bytes)
      expect(await kin.prepare()).toBe(false)
      expect(kin.getState()).toMatchObject({ step: 'idle', error: KIN_INSTALLER_NOT_COMPLETE })
      expect(existsSync(copy)).toBe(false)
      expect(kin.takePrepared()).toBeNull()
    }
    rmSync(file)
    expect(await kin.prepare()).toBe(false)
    writeFileSync(file, INSTALLER)
    expect(await kin.prepare()).toBe(true)
    expect(kin.getState().error).toBe('')
  })

  it('looks again before it copies, and does not run twice', async () => {
    build(BUILT + 5000)
    const kin = updater()
    await kin.look()
    build(BUILT + 7000)
    expect(await Promise.all([kin.prepare(), kin.prepare()])).toEqual([true, false])
    expect(kin.takePrepared()?.builtAt).toBe(BUILT + 7000)
    kin.cancel('Kin could not close.')
    expect(kin.getState()).toMatchObject({ step: 'idle', error: 'Kin could not close.' })
  })

  it('has nothing to copy when the installer is gone', async () => {
    build(BUILT + 5000)
    const kin = updater()
    await kin.look()
    rmSync(folder, { recursive: true })
    expect(await kin.prepare()).toBe(false)
    expect(kin.getState()).toMatchObject({
      found: 'no-folder',
      next: null,
      error: 'The new installer is not in the folder now.'
    })
  })
})
