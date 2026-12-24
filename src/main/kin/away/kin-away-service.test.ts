import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { WebContents } from 'electron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { folder, idle } = vi.hoisted(() => ({ folder: { path: '' }, idle: { seconds: 0 } }))

vi.mock('electron', () => ({
  app: { getPath: () => folder.path },
  powerMonitor: { getSystemIdleTime: () => idle.seconds }
}))

const HOUR = 60 * 60_000
const EVENING = new Date(2026, 11, 23, 23, 0).getTime()
const file = (): string => path.join(folder.path, 'kin', 'presence.json')
const saved = (): Record<string, unknown> => JSON.parse(readFileSync(file(), 'utf8'))
const page = () => {
  const events: Record<string, () => void> = {}
  const send = vi.fn()
  const once = (name: string, run: () => void): void => void (events[name] = run)
  return { send, events, contents: { send, once } as unknown as WebContents }
}
const start = async () => {
  vi.resetModules()
  const service = await import('./kin-away-service')
  service.startKinAway()
  return service
}
/** The time goes on without a key or a mouse move. */
const rest = (ms: number): void => {
  idle.seconds += ms / 1000
  vi.advanceTimersByTime(ms)
}

beforeEach(() => {
  folder.path = mkdtempSync(path.join(os.tmpdir(), 'kin-away-'))
  idle.seconds = 0
  vi.useFakeTimers({ now: EVENING })
})
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  rmSync(folder.path, { recursive: true, force: true })
})

describe('the morning card in the main process', () => {
  it('has no card at the first start', async () => {
    const service = await start()
    expect(service.loadKinAway(page().contents)).toBeNull()
    expect(saved()).toMatchObject({ seen: EVENING, away: null })
  })

  it('makes one when the user is back after a night', async () => {
    const service = await start()
    const window = page()
    service.loadKinAway(window.contents)
    rest(9 * HOUR)
    expect(window.send).not.toHaveBeenCalled()
    idle.seconds = 0
    vi.advanceTimersByTime(15_000)
    const away = { from: EVENING, to: EVENING + 9 * HOUR + 15_000, before: 0 }
    expect(window.send).toHaveBeenCalledExactlyOnceWith('kin:away:update', away)
    expect(saved()).toMatchObject({ away })
  })

  it('makes one when Kin was closed in the night', async () => {
    mkdirSync(path.dirname(file()), { recursive: true })
    writeFileSync(file(), JSON.stringify({ seen: EVENING - 9 * HOUR, away: null, back: 0 }))
    const service = await start()
    expect(service.loadKinAway(page().contents)).toEqual({
      from: EVENING - 9 * HOUR,
      to: EVENING,
      before: 0
    })
  })

  it('stays away after the user closed it, also after a restart', async () => {
    mkdirSync(path.dirname(file()), { recursive: true })
    writeFileSync(file(), JSON.stringify({ seen: EVENING - 9 * HOUR, away: null, back: 0 }))
    let service = await start()
    const window = page()
    service.loadKinAway(window.contents)
    service.closeKinAway()
    expect(window.send).toHaveBeenCalledExactlyOnceWith('kin:away:update', null)
    service.closeKinAway()
    expect(window.send).toHaveBeenCalledOnce()
    vi.clearAllTimers()
    service = await start()
    expect(service.loadKinAway(page().contents)).toBeNull()
  })

  it('writes at most every 5 minutes, and forgets a closed window', async () => {
    const service = await start()
    const window = page()
    service.loadKinAway(window.contents)
    window.events.destroyed!()
    vi.advanceTimersByTime(4 * 60_000)
    expect(saved()).toMatchObject({ seen: EVENING })
    vi.advanceTimersByTime(60_000)
    expect(saved()).toMatchObject({ seen: EVENING + 5 * 60_000 })
    rest(9 * HOUR)
    idle.seconds = 0
    vi.advanceTimersByTime(15_000)
    expect(window.send).not.toHaveBeenCalled()
  })
})
