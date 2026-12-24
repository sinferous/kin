// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { KinNight, KinNightTask } from '../../../../shared/kin/kin-night-queue'

const GB = 1024 ** 3
const TAB = 'aaaaaaaa-1111-4222-8333-444455556666'
const LEAF = 'bbbbbbbb-1111-4222-8333-444455556666'

const mocks = vi.hoisted(() => ({
  launch: vi.fn(),
  asks: vi.fn(),
  refresh: vi.fn(),
  save: vi.fn(),
  load: vi.fn(),
  ram: vi.fn(),
  state: {
    agentStatusByPaneKey: new Map<string, unknown>(),
    rateLimits: {} as Record<string, unknown>,
    refreshProviderUsage: (_agent: string): Promise<void> => Promise.resolve()
  }
}))
vi.mock('@/store', () => ({ useAppStore: { getState: () => mocks.state } }))
vi.mock('./kin-night-launch', () => ({
  kinNightAgent: () => 'claude',
  launchKinNightTask: mocks.launch
}))
vi.mock('../inbox/use-kin-inbox', () => ({ kinChatAsks: mocks.asks }))

const { tickKinNight } = await import('./kin-night-engine')
const { addKinNightTask, loadKinNightStore, startKinNight, stopKinNight, useKinNightStore } =
  await import('./kin-night-store')

const tasks = (): KinNightTask[] => useKinNightStore.getState().night.tasks
const states = (): string =>
  tasks()
    .map((t) => t.state)
    .join(' ')
/** The chat's row, `ago` milliseconds after its last change of state. */
function chatIs(state: string, ago = 0, more: object = {}): void {
  mocks.state.agentStatusByPaneKey = new Map([
    [`${TAB}:${LEAF}`, { state, stateStartedAt: Date.now() - ago, updatedAt: Date.now(), ...more }]
  ])
}
async function tick(): Promise<void> {
  await tickKinNight()
  // The chat starts beside the tick.
  await new Promise((resolve) => setTimeout(resolve, 0))
}

beforeEach(async () => {
  for (const mock of [mocks.launch, mocks.asks, mocks.refresh, mocks.save, mocks.load, mocks.ram]) {
    mock.mockReset()
  }
  mocks.launch.mockResolvedValue({ place: TAB })
  mocks.asks.mockReturnValue(null)
  mocks.save.mockResolvedValue(undefined)
  mocks.ram.mockResolvedValue({ free: 20 * GB, needed: 6 * GB })
  mocks.load.mockResolvedValue({ tasks: [], max: 5, since: 0, run: null } satisfies KinNight)
  mocks.state.agentStatusByPaneKey = new Map()
  mocks.state.rateLimits = { claude: { updatedAt: Date.now(), session: { usedPercent: 10 } } }
  mocks.state.refreshProviderUsage = mocks.refresh.mockResolvedValue(undefined)
  vi.stubGlobal('api', undefined)
  Object.assign(window, {
    api: { kin: { night: { save: mocks.save, load: mocks.load, ram: mocks.ram } } }
  })
  useKinNightStore.setState({ ready: false, hold: null })
  await loadKinNightStore()
})

describe('the night queue engine', () => {
  it('starts nothing until the user presses Start', async () => {
    addKinNightTask('First', 'w')
    await tick()
    expect(mocks.launch).not.toHaveBeenCalled()
    expect(states()).toBe('queued')
  })

  it('runs two tasks, one after the other, and ends the night', async () => {
    addKinNightTask(' First ', 'w')
    addKinNightTask('Second', 'w')
    startKinNight()
    await tick()
    expect(mocks.launch).toHaveBeenCalledOnce()
    expect(mocks.launch.mock.calls[0][0]).toMatchObject({ text: 'First', workspace: 'w' })
    expect(tasks()[0]).toMatchObject({ state: 'running', place: TAB })

    chatIs('working', 0, { providerSession: { key: 'session_id', id: 's1' } })
    await tick()
    expect(states()).toBe('running queued')
    expect(tasks()[0]).toMatchObject({ began: true, session: 's1' })

    chatIs('done', 30_000)
    mocks.launch.mockResolvedValue({ place: 'another' })
    await tick()
    expect(states()).toBe('done running')
    expect(tasks()[1].place).toBe('another')

    mocks.state.agentStatusByPaneKey = new Map([
      ['agent-chat:none', { state: 'done', stateStartedAt: 0, updatedAt: 0 }]
    ])
    stopKinNight()
    await tick()
    expect(states()).toBe('done running')
    expect(mocks.launch).toHaveBeenCalledTimes(2)
  })

  it('goes on with the next task when a chat waits for the user', async () => {
    addKinNightTask('First', 'w')
    addKinNightTask('Second', 'w')
    startKinNight()
    await tick()
    chatIs('blocked', 61_000)
    mocks.asks.mockReturnValue('Asks for permission: Bash')
    await tick()
    expect(tasks()[0]).toMatchObject({ state: 'stuck', why: 'Asks for permission: Bash' })
    expect(mocks.launch).toHaveBeenCalledTimes(2)
  })

  it('does not call a task done before it read the last message', async () => {
    addKinNightTask('First', 'w')
    startKinNight()
    await tick()
    chatIs('done', 60_000)
    mocks.asks.mockReturnValue(undefined)
    await tick()
    expect(states()).toBe('running')
    mocks.asks.mockReturnValue('Shall I also delete the old file?')
    chatIs('done', 61_000)
    await tick()
    expect(tasks()[0]).toMatchObject({ state: 'stuck', why: 'Shall I also delete the old file?' })
  })

  it('shows why it waits, and starts when the reason is gone', async () => {
    addKinNightTask('First', 'w')
    mocks.ram.mockResolvedValue({ free: 3 * GB, needed: 6 * GB })
    startKinNight()
    await tick()
    expect(useKinNightStore.getState().hold).toEqual({ kind: 'ram', free: 3 * GB, needed: 6 * GB })
    mocks.ram.mockResolvedValue({ free: 9 * GB, needed: 6 * GB })
    await tick()
    expect(useKinNightStore.getState().hold).toBeNull()
    expect(states()).toBe('running')
  })

  it('reads the usage again when the number is old, and waits from 90%', async () => {
    addKinNightTask('First', 'w')
    mocks.state.rateLimits = { claude: { updatedAt: 0, session: { usedPercent: 10 } } }
    mocks.refresh.mockImplementation(async () => {
      mocks.state.rateLimits = {
        claude: { updatedAt: Date.now(), session: { usedPercent: 95, resetsAt: Date.now() + 9e6 } }
      }
    })
    startKinNight()
    await tick()
    expect(mocks.refresh).toHaveBeenCalledWith('claude')
    expect(useKinNightStore.getState().hold).toMatchObject({ kind: 'limit', usedPercent: 95 })
    expect(states()).toBe('queued')
    await tick()
    expect(mocks.refresh).toHaveBeenCalledOnce()
  })

  it('does not start a task when the user presses Stop meanwhile', async () => {
    addKinNightTask('First', 'w')
    mocks.ram.mockImplementation(async () => {
      stopKinNight()
      return { free: 9 * GB, needed: 6 * GB }
    })
    startKinNight()
    await tick()
    expect(mocks.launch).not.toHaveBeenCalled()
    expect(states()).toBe('queued')
  })

  it('goes on with the next task when a chat cannot start', async () => {
    addKinNightTask('First', 'gone')
    addKinNightTask('Second', 'w')
    mocks.launch.mockResolvedValueOnce({ why: 'The workspace is gone' })
    startKinNight()
    await tick()
    expect(tasks()[0]).toMatchObject({ state: 'failed', why: 'The workspace is gone' })
    await tick()
    expect(states()).toBe('failed running')
  })

  it('saves each change, and nothing before the list came from the disk', async () => {
    useKinNightStore.setState({ ready: false })
    expect(addKinNightTask('Early', 'w')).toBe(false)
    expect(mocks.save).not.toHaveBeenCalled()
    await loadKinNightStore()
    expect(addKinNightTask('  ', 'w')).toBe(false)
    expect(addKinNightTask('First', 'w')).toBe(true)
    expect(mocks.save).toHaveBeenCalledOnce()
    expect(mocks.save.mock.calls[0][0].tasks[0].text).toBe('First')
  })
})
