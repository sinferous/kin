import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const quit = vi.hoisted(() => ({ run: () => {} }))
vi.mock('electron', () => ({ app: { once: (_: string, run: () => void) => (quit.run = run) } }))
const { sendKinNotchVoice, startKinNotchFeed } = await import('./kin-notch-feed')

const dir = mkdtempSync(path.join(tmpdir(), 'kin-feed-'))
const file = path.join(dir, 'Kin', 'notch-feed.json')

beforeAll(async () => {
  vi.stubEnv('LOCALAPPDATA', dir)
  startKinNotchFeed(() => {})
  await vi.waitFor(() => readFileSync(file, 'utf8'))
})
afterAll(() => {
  quit.run()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

// The feed file is at another place on macOS.
describe.skipIf(process.platform !== 'win32')('voice on the notch feed', () => {
  const voice = { phase: 'listening', chat: 'Site', text: `${'a'.repeat(400)} end` } as const

  it('says that no notch listens', () => {
    expect(sendKinNotchVoice(voice)).toBe(false)
  })

  it('gives the last words to a notch with the token, and to nobody else', async () => {
    const { port, token } = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>
    const url = `http://127.0.0.1:${port}/events`
    expect((await fetch(url)).status).toBe(401)

    const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } })
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
    expect((await reader.read()).value).toContain(': kin')
    expect(sendKinNotchVoice(voice)).toBe(true)
    const message = (await reader.read()).value ?? ''
    expect(message).toMatch(/^event: voice\ndata: /)
    const shown = JSON.parse(message.split('data: ')[1]) as { text: string; chat: string }
    expect(shown.chat).toBe('Site')
    expect(shown.text).toHaveLength(300)
    expect(shown.text.endsWith(' end')).toBe(true)
    await reader.cancel()
  })
})
