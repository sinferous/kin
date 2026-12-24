// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { KinVoiceChatWithTarget } from '../voice/kin-voice-chat'

const mocks = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  save: vi.fn(),
  insert: vi.fn(),
  send: vi.fn()
}))
vi.mock('@/store', () => ({ useAppStore: { getState: () => mocks.state } }))
vi.mock('@/store/index', () => ({ useAppStore: { getState: () => mocks.state } }))

const { useKinNightStore } = await import('./kin-night-store')
const { withKinNightVoice } = await import('./kin-night-voice')

const worktree = (id: string, displayName: string, lastActivityAt: number) => ({
  id,
  displayName,
  path: `C:/w/${id}`,
  repoId: 'r',
  lastActivityAt
})
const chat = (workspace: string | null, more: object = {}): KinVoiceChatWithTarget => ({
  target: { kind: 'composer', root: document.createElement('div'), insert: () => true },
  name: 'School',
  workspace,
  block: () => null,
  insert: mocks.insert,
  send: mocks.send,
  ...more
})
const tasks = (): string[] =>
  useKinNightStore.getState().night.tasks.map((t) => `${t.workspace}: ${t.text}`)

beforeEach(() => {
  mocks.save.mockReset().mockResolvedValue(undefined)
  mocks.insert.mockReset().mockResolvedValue(true)
  mocks.send.mockReset().mockResolvedValue(true)
  mocks.state = {
    worktreesByRepo: { r: [worktree('school', 'School', 1), worktree('shop', 'Shop', 2)] },
    folderWorkspaces: [],
    repos: [],
    tabsByWorktree: {},
    activeWorkspaceKey: 'worktree:shop'
  }
  Object.assign(window, { api: { kin: { night: { save: mocks.save } } } })
  useKinNightStore.setState({ ready: true, night: { tasks: [], max: 5, since: 0, run: null } })
})

describe('talk key and the night queue', () => {
  it('puts a task that starts with "Tonight" in the list, not in the chat', async () => {
    const voice = withKinNightVoice(chat('worktree:school'))!
    expect(voice.name).toBe('School')
    expect(voice.read!('Tonight, sort the photos.')).toEqual({
      kind: 'save',
      text: 'School: Sort the photos.'
    })
    expect(voice.name).toBe("tonight's list")
    // Shown, but not saved yet.
    expect(tasks()).toEqual([])
    expect(await voice.insert('Tonight, sort the photos.')).toBe(true)
    expect(tasks()).toEqual([])
    expect(await voice.send()).toBe(true)
    expect(tasks()).toEqual(['school: Sort the photos.'])
    expect(mocks.insert).not.toHaveBeenCalled()
    expect(mocks.send).not.toHaveBeenCalled()
  })

  it('leaves other words to the chat', async () => {
    const block = vi.fn(() => 'draft' as const)
    const voice = withKinNightVoice(chat('worktree:school', { block }))!
    expect(voice.read!('Make the poster for tonight')).toBeNull()
    expect(voice.name).toBe('School')
    expect(voice.block()).toBe('draft')
    expect(voice.notes).toBeUndefined()
    await voice.insert('Make the poster for tonight')
    await voice.send()
    expect(mocks.insert).toHaveBeenCalledWith('Make the poster for tonight')
    expect(mocks.send).toHaveBeenCalledOnce()
    expect(tasks()).toEqual([])
  })

  it('keeps the commands of the review tray', () => {
    const read = vi.fn(() => ({ kind: 'now' as const }))
    const voice = withKinNightVoice(chat(null, { read }))!
    expect(voice.read!('Next')).toEqual({ kind: 'now' })
    expect(voice.read!('Tonight, check the menu')).toMatchObject({ text: 'Shop: Check the menu' })
    expect(read).toHaveBeenCalledOnce()
  })

  it('does not care about a draft in the chat', () => {
    const voice = withKinNightVoice(chat('worktree:school', { block: () => 'draft' }))!
    voice.read!('Tonight sort the photos')
    expect(voice.block()).toBeNull()
  })

  it('works without an open chat, in the active workspace', async () => {
    const voice = withKinNightVoice(null)!
    expect(voice.name).toBe("tonight's list")
    expect(voice.read!('Sort the photos')).toEqual({
      kind: 'no',
      why: 'Open a chat in Kin first',
      keep: true
    })
    expect(voice.read!('Tonight, check the menu')).toMatchObject({ text: 'Shop: Check the menu' })
    await voice.send()
    expect(tasks()).toEqual(['shop: Check the menu'])
  })

  it('takes no approval, no code and no empty task', () => {
    const voice = withKinNightVoice(chat('worktree:school'))!
    for (const words of ['Tonight, go', 'Tonight: approved.', 'Tonight, okay K Q Y nine']) {
      expect(voice.read!(words), words).toMatchObject({ kind: 'no', keep: true })
    }
    expect(voice.read!('Tonight.')).toMatchObject({ kind: 'no', keep: false })
    expect(voice.name).toBe('School')
  })

  it('does not lose words when the list is not loaded, or no workspace is open', async () => {
    useKinNightStore.setState({ ready: false })
    const voice = withKinNightVoice(chat('worktree:school'))!
    voice.read!('Tonight, sort the photos')
    expect(await voice.insert('')).toBe(false)
    mocks.state = { ...mocks.state, worktreesByRepo: {} }
    expect(withKinNightVoice(null)).toBeNull()
  })
})
