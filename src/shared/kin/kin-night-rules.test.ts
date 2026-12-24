import { describe, expect, it } from 'vitest'
import { emptyKinNight, type KinNight, type KinNightTask } from './kin-night-queue'
import { beginKinNight, kinNightChatOf, settleKinNight, type KinNightChat } from './kin-night-rules'

const NOW = 1_800_000_000_000
const SECOND = 1000
const MINUTE = 60 * SECOND
const GB = 1024 ** 3
const FREE = { ram: { free: 20 * GB, needed: 6 * GB }, limit: null }

const task = (id: string, more: Partial<KinNightTask> = {}): KinNightTask => ({
  id,
  text: `Task ${id}`,
  workspace: 'w1',
  state: 'queued',
  addedAt: NOW - 60 * MINUTE,
  ...more
})
const night = (tasks: KinNightTask[], more: Partial<KinNight> = {}): KinNight => ({
  tasks,
  max: 5,
  since: NOW - 30 * MINUTE,
  run: { started: 0 },
  ...more
})
const running = (more: Partial<KinNightTask> = {}): KinNightTask =>
  task('a', { state: 'running', startedAt: NOW - 10 * MINUTE, began: true, ...more })

/** The first task after the rules saw this chat. */
function after(first: KinNightTask, chat: Partial<KinNightChat> | null, missing = 0): KinNightTask {
  const full = chat ? { is: 'working' as const, since: NOW, seen: NOW, ...chat } : null
  return settleKinNight(night([first, task('b')]), { now: NOW, chatOf: () => full, missing })
    .tasks[0]
}

describe('beginKinNight', () => {
  const begin = (n: KinNight, facts: Partial<Parameters<typeof beginKinNight>[1]> = {}) =>
    beginKinNight(n, { now: NOW, ...FREE, ...facts })

  it('starts the first task of the list, and only one', () => {
    const first = begin(night([task('x', { state: 'done' }), task('a'), task('b')]))
    expect(first.start).toMatchObject({ id: 'a', state: 'running', startedAt: NOW })
    expect(first.night.tasks.map((t) => t.state)).toEqual(['done', 'running', 'queued'])
    expect(first.night.run?.started).toBe(1)
    const second = begin(first.night)
    expect(second.start).toBeNull()
    expect(second.night).toBe(first.night)
  })

  it('never starts before the user presses the button', () => {
    const idle = night([task('a')], { run: null })
    expect(begin(idle)).toEqual({ night: idle, start: null, hold: null })
  })

  it('waits when a new chat has not enough memory, on any PC', () => {
    const list = night([task('a')])
    expect(begin(list, { ram: { free: 5.9 * GB, needed: 6 * GB } })).toEqual({
      night: list,
      start: null,
      hold: { kind: 'ram', free: 5.9 * GB, needed: 6 * GB }
    })
    expect(begin(list, { ram: { free: 6 * GB, needed: 6 * GB } }).start?.id).toBe('a')
    expect(begin(list, { ram: null }).start?.id).toBe('a')
  })

  it('waits from 90% of the 5-hour limit until its reset', () => {
    const list = night([task('a')])
    const used = (usedPercent: number, resetsAt: number | null) =>
      begin(list, { limit: { usedPercent, resetsAt } })
    expect(used(89.9, NOW + MINUTE).start?.id).toBe('a')
    expect(used(90, NOW + MINUTE)).toEqual({
      night: list,
      start: null,
      hold: { kind: 'limit', usedPercent: 90, resetsAt: NOW + MINUTE }
    })
    expect(used(100, null).hold).toEqual({ kind: 'limit', usedPercent: 100, resetsAt: null })
    // The number is from before the reset.
    expect(used(100, NOW).start?.id).toBe('a')
    // Another agent, or no answer from the server.
    expect(begin(list, { limit: null }).start?.id).toBe('a')
  })

  it('ends the night at the maximum number of tasks', () => {
    const full = begin(night([task('a')], { max: 2, run: { started: 2 } }))
    expect(full.start).toBeNull()
    expect(full.night.run).toBeNull()
    expect(full.night.tasks[0].state).toBe('queued')
  })

  it('ends the night when no task is left', () => {
    expect(begin(night([task('a', { state: 'done' })])).night.run).toBeNull()
  })
})

describe('settleKinNight', () => {
  it('keeps the same object when nothing changed', () => {
    const list = night([running(), task('b')])
    const chat: KinNightChat = { is: 'working', since: NOW - MINUTE, seen: NOW }
    expect(settleKinNight(list, { now: NOW, chatOf: () => chat, missing: 0 })).toBe(list)
  })

  it('remembers that the chat got the task, and its session', () => {
    const fresh = running({ began: undefined, startedAt: NOW - SECOND })
    expect(after(fresh, { is: 'new', session: 's1' })).toMatchObject({ session: 's1' })
    expect(after(fresh, { is: 'new' }).began).toBeUndefined()
    expect(after(fresh, { is: 'working', session: 's1' })).toMatchObject({
      state: 'running',
      began: true,
      session: 's1'
    })
  })

  it('fails when the chat does not start or does not get the task', () => {
    const early = running({ began: undefined, startedAt: NOW - 2 * MINUTE })
    const late = running({ began: undefined, startedAt: NOW - 4 * MINUTE })
    expect(after(early, null).state).toBe('running')
    expect(after(late, null)).toMatchObject({
      state: 'failed',
      why: 'The chat did not start',
      endedAt: NOW
    })
    expect(after(late, { is: 'new' }).why).toBe('The chat did not get the task')
  })

  it('is done some seconds after the last turn, because a hook can wake the chat again', () => {
    expect(after(running(), { is: 'done', since: NOW - 5 * SECOND }).state).toBe('running')
    expect(after(running(), { is: 'done', since: NOW - 25 * SECOND })).toMatchObject({
      state: 'done',
      endedAt: NOW
    })
  })

  it('is stuck when the chat waits for the user for a minute', () => {
    const line = 'Asks for permission: Bash'
    expect(after(running(), { is: 'asks', line, since: NOW - 30 * SECOND }).state).toBe('running')
    expect(after(running(), { is: 'asks', line, since: NOW - 2 * MINUTE })).toMatchObject({
      state: 'stuck',
      why: line
    })
  })

  it('is stuck when the chat was closed or stopped, or shows no sign of life', () => {
    expect(after(running(), null, 30 * SECOND).state).toBe('running')
    expect(after(running(), null, 2 * MINUTE)).toMatchObject({
      state: 'stuck',
      why: 'The chat was closed'
    })
    expect(after(running(), { is: 'new', since: NOW - 2 * MINUTE }).why).toBe('The chat was closed')
    expect(
      after(running(), { is: 'stopped', line: 'You stopped it', since: NOW - MINUTE })
    ).toMatchObject({ state: 'stuck', why: 'You stopped it' })
    const long = { is: 'working' as const, since: NOW - 300 * MINUTE }
    expect(after(running(), { ...long, seen: NOW - 50 * MINUTE }).state).toBe('running')
    expect(after(running(), { ...long, seen: NOW - 61 * MINUTE })).toMatchObject({
      state: 'stuck',
      why: 'No sign of life for an hour'
    })
  })

  it('does not wait all night for a command that never ends', () => {
    expect(after(running(), { is: 'background', since: NOW - 29 * MINUTE }).state).toBe('running')
    expect(after(running(), { is: 'background', since: NOW - 31 * MINUTE }).state).toBe('done')
  })

  it('fails with the words of the chat', () => {
    expect(
      after(running(), { is: 'failed', line: 'No internet', since: NOW - MINUTE })
    ).toMatchObject({ state: 'failed', why: 'No internet' })
  })

  it('counts a stuck task as done when the user answered and the chat finished', () => {
    const stuck = task('a', {
      state: 'stuck',
      why: 'Asks you a question',
      endedAt: NOW - 60 * MINUTE
    })
    expect(after(stuck, { is: 'done', since: NOW - 5 * MINUTE })).toMatchObject({
      state: 'done',
      why: '',
      endedAt: NOW - 5 * MINUTE
    })
    expect(after(stuck, { is: 'done', since: NOW - 90 * MINUTE })).toBe(stuck)
    expect(after(stuck, { is: 'working' })).toBe(stuck)
    expect(after(stuck, null)).toBe(stuck)
  })

  it('keeps the 50 newest results and every task that did not run', () => {
    const old = Array.from({ length: 50 }, (_, i) =>
      task(`old${i}`, { state: 'done', endedAt: NOW - (i + 1) * MINUTE })
    )
    const list = settleKinNight(night([...old, running(), task('b')]), {
      now: NOW,
      chatOf: () => ({ is: 'done', since: NOW - MINUTE, seen: NOW }),
      missing: 0
    })
    expect(list.tasks).toHaveLength(51)
    expect(list.tasks.some((t) => t.id === 'old49')).toBe(false)
    expect(list.tasks.at(-1)?.id).toBe('b')
  })
})

describe('kinNightChatOf', () => {
  type Row = Parameters<typeof kinNightChatOf>[0]
  const row = (more: Partial<Row>): Row => ({
    state: 'done',
    stateStartedAt: NOW - MINUTE,
    updatedAt: NOW,
    ...more
  })
  const main = (
    outcome: 'success' | 'failure' | 'cancellation',
    failure?: { error: string; message?: string }
  ) => ({
    state: 'done' as const,
    outcome,
    stateStartedAt: NOW - 2 * MINUTE,
    ...(failure ? { failure } : {})
  })

  it('reads the state of a chat', () => {
    expect(kinNightChatOf(row({ state: 'working' }), null)).toEqual({
      is: 'working',
      since: NOW - MINUTE,
      seen: NOW
    })
    expect(kinNightChatOf(row({ sessionBoundary: true }), null).is).toBe('new')
    expect(kinNightChatOf(row({ mainAgent: main('success') }), null).is).toBe('done')
    expect(kinNightChatOf(row({ interrupted: true }), 'Asks').is).toBe('stopped')
    expect(kinNightChatOf(row({ mainAgent: main('cancellation') }), null).is).toBe('stopped')
    expect(
      kinNightChatOf(row({ providerSession: { key: 'session_id', id: 's1' } }), null).session
    ).toBe('s1')
  })

  it('counts background work from the end of the turn', () => {
    expect(
      kinNightChatOf(
        row({ state: 'working', workingMode: 'monitoring', mainAgent: main('success') }),
        null
      )
    ).toMatchObject({ is: 'background', since: NOW - 2 * MINUTE })
  })

  it('says what the chat asks', () => {
    expect(kinNightChatOf(row({ state: 'blocked' }), 'Asks for permission: Bash')).toMatchObject({
      is: 'asks',
      line: 'Asks for permission: Bash'
    })
    expect(kinNightChatOf(row({ state: 'waiting' }), null).line).toBe('Waits for you')
    expect(kinNightChatOf(row({}), 'Shall I go on?')).toMatchObject({
      is: 'asks',
      line: 'Shall I go on?'
    })
  })

  it('tells the usage limit from other errors', () => {
    const failed = (error: string, message?: string) =>
      kinNightChatOf(row({ mainAgent: main('failure', { error, message }) }), null)
    expect(failed('rate_limit')).toMatchObject({
      is: 'stopped',
      line: 'The usage limit stopped it'
    })
    expect(failed('server_error', 'The server did not answer')).toMatchObject({
      is: 'failed',
      line: 'The server did not answer'
    })
    expect(failed('unknown').line).toBe('The chat ended with an error')
  })
})

it('starts with no tasks', () => {
  expect(emptyKinNight()).toEqual({ tasks: [], max: 5, since: 0, run: null })
})
