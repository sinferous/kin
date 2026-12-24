import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KinNight } from '../../../shared/kin/kin-night-queue'

const { folder, blocker } = vi.hoisted(() => ({
  folder: { path: '' },
  blocker: { on: new Set<number>(), next: 1 }
}))

vi.mock('electron', () => ({
  app: { getPath: () => folder.path },
  powerSaveBlocker: {
    start: () => {
      const id = blocker.next++
      blocker.on.add(id)
      return id
    },
    stop: (id: number) => blocker.on.delete(id),
    isStarted: (id: number) => blocker.on.has(id)
  }
}))

const GB = 1024 ** 3
const file = (): string => path.join(folder.path, 'kin', 'night.json')
const night = (more: Partial<KinNight> = {}): KinNight => ({
  tasks: [{ id: 'a', text: 'Fix it', workspace: 'w', state: 'queued', addedAt: 1 }],
  max: 4,
  since: 0,
  run: null,
  ...more
})
const fresh = async () => {
  vi.resetModules()
  return import('./kin-night-service')
}

beforeEach(() => {
  folder.path = mkdtempSync(path.join(os.tmpdir(), 'kin-night-'))
  blocker.on.clear()
})
afterAll(() => rmSync(folder.path, { recursive: true, force: true }))

describe('the night queue on the disk', () => {
  it('starts empty, and with a broken file too', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let service = await fresh()
    expect(service.loadKinNight()).toEqual({ tasks: [], max: 5, since: 0, run: null })
    expect(warn).not.toHaveBeenCalled()
    service.saveKinNight(night())
    writeFileSync(file(), '{"tasks": [')
    service = await fresh()
    expect(service.loadKinNight().tasks).toEqual([])
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  it('keeps the list for the next start', async () => {
    let service = await fresh()
    service.saveKinNight(night())
    expect(JSON.parse(readFileSync(file(), 'utf8'))).toEqual({ version: 1, ...night() })
    service = await fresh()
    expect(service.loadKinNight()).toEqual(night())
  })

  it('goes on after a reload of the window, but not after a restart of Kin', async () => {
    const tasks = [{ ...night().tasks[0], state: 'running' as const, startedAt: 2 }]
    const run = { started: 1 }
    let service = await fresh()
    service.saveKinNight(night({ tasks, run }))
    expect(service.loadKinNight()).toEqual(night({ tasks, run }))
    service = await fresh()
    expect(service.loadKinNight()).toMatchObject({ run: null, tasks: [{ state: 'stuck' }] })
  })

  it('keeps the PC awake only while the queue runs', async () => {
    const service = await fresh()
    const run = { started: 0 }
    service.saveKinNight(night())
    expect(blocker.on.size).toBe(0)
    service.saveKinNight(night({ run }))
    service.saveKinNight(night({ run, max: 6 }))
    expect(blocker.on.size).toBe(1)
    service.saveKinNight(night())
    expect(blocker.on.size).toBe(0)
    service.saveKinNight(night({ run }))
    expect(blocker.on.size).toBe(1)
  })
})

it('asks for memory that fits the PC, and for none on a Mac', async () => {
  const { kinNightRam } = await fresh()
  expect(kinNightRam('win32', 9 * GB, 32 * GB)).toEqual({ free: 9 * GB, needed: 6 * GB })
  expect(kinNightRam('win32', 3 * GB, 8 * GB)?.needed).toBeCloseTo(1.6 * GB, -1)
  expect(kinNightRam('darwin', GB, 16 * GB)).toBeNull()
})
