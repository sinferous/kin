import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KinTalkKind, KinTalkSubject } from '../../../../shared/kin/kin-talk-lines'
import type { KinTalkChat } from '../../../../shared/kin/kin-talk-updates'
import { GROUP_MS, KinTalker, type KinTalkQuiet } from './kin-talker'

/** Plain words, so that these tests are about when and what, not about the choice of a line. */
const lines = {
  line: (kind: KinTalkKind, { who, many }: KinTalkSubject): string =>
    kind === 'failed'
      ? `${who} stopped with an error.`
      : `${who} ${many ? 'are' : 'is'} ${kind === 'done' ? 'finished' : 'waiting for you'}.`
}

const chat = (name: string, state: KinTalkChat['state']): KinTalkChat => ({
  key: name,
  name,
  state
})

function setup(answer: string | null = 'One. Two. Three.') {
  const said: string[] = []
  const notes: string[] = []
  let done: (() => void) | null = null
  const box = { quiet: null as KinTalkQuiet | null, talking: false }
  const talker = new KinTalker({
    quiet: () => box.quiet,
    say: (sentence) => {
      said.push(sentence)
      return new Promise((resolve) => (done = resolve))
    },
    hush: () => done?.(),
    lastAnswer: () => answer,
    lines,
    onTalking: (on) => (box.talking = on),
    note: (text) => notes.push(text)
  })
  const finish = async (): Promise<void> => {
    done?.()
    await vi.advanceTimersByTimeAsync(0)
  }
  const group = (): Promise<unknown> => vi.advanceTimersByTimeAsync(GROUP_MS)
  const setQuiet = async (quiet: KinTalkQuiet | null): Promise<void> => {
    box.quiet = quiet
    talker.onQuiet()
    await vi.advanceTimersByTimeAsync(0)
  }
  return { talker, said, notes, box, finish, group, setQuiet }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('short updates', () => {
  it('says changes that come together as one line', async () => {
    const t = setup()
    t.talker.onChats([chat('A', 'working'), chat('B', 'working')])
    t.talker.onChats([chat('A', 'done'), chat('B', 'working')])
    await vi.advanceTimersByTimeAsync(500)
    t.talker.onChats([chat('A', 'done'), chat('B', 'done')])
    await t.group()
    expect(t.said).toEqual(['A and B are finished.'])
    expect(t.box.talking).toBe(true)
    await t.finish()
    expect(t.box.talking).toBe(false)
  })

  it('waits for the end of the line before the next one', async () => {
    const t = setup()
    t.talker.onChats([chat('A', 'working'), chat('B', 'working')])
    t.talker.onChats([chat('A', 'done'), chat('B', 'working')])
    await t.group()
    t.talker.onChats([chat('A', 'done'), chat('B', 'waiting')])
    await t.group()
    expect(t.said).toEqual(['A is finished.'])
    await t.finish()
    await t.group()
    expect(t.said).toEqual(['A is finished.', 'B is waiting for you.'])
  })

  it.each(['muted', 'meeting'] as const)('drops the news while %s', async (quiet) => {
    const t = setup()
    t.talker.onChats([chat('A', 'working')])
    await t.setQuiet(quiet)
    t.talker.onChats([chat('A', 'done')])
    await t.group()
    await t.setQuiet(null)
    await t.group()
    expect(t.said).toEqual([])
    expect(t.box.talking).toBe(false)
  })

  it('keeps the news of a recording for after it', async () => {
    const t = setup()
    t.talker.onChats([chat('A', 'working')])
    await t.setQuiet('recording')
    t.talker.onChats([chat('A', 'done')])
    await t.group()
    expect(t.said).toEqual([])
    await t.setQuiet(null)
    await t.group()
    expect(t.said).toEqual(['A is finished.'])
  })

  it('uses no tokens: no request leaves, and only the name and the state are said', async () => {
    const calls = vi.fn()
    vi.stubGlobal('fetch', calls)
    vi.stubGlobal('window', { api: new Proxy({}, { get: calls }) })
    const t = setup('A long answer.')
    t.talker.onChats([chat('A', 'working')])
    t.talker.onChats([chat('A', 'done')])
    await t.group()
    await t.finish()
    t.talker.read()
    await t.finish()
    expect(t.said).toEqual(['A is finished.', 'A long answer.'])
    expect(calls).not.toHaveBeenCalled()
  })
})

describe('reading the last answer', () => {
  it('reads each sentence and then is silent', async () => {
    const t = setup()
    t.talker.read()
    await t.finish()
    await t.finish()
    expect(t.said).toEqual(['One.', 'Two.', 'Three.'])
    expect(t.talker.reading).toBe(true)
    await t.finish()
    expect(t.talker.reading).toBe(false)
    expect(t.box.talking).toBe(false)
  })

  it('stops with the same key', async () => {
    const t = setup()
    t.talker.read()
    t.talker.read()
    await vi.advanceTimersByTimeAsync(0)
    expect(t.said).toEqual(['One.'])
    expect(t.box.talking).toBe(false)
  })

  it('takes over from an update', async () => {
    const t = setup()
    t.talker.onChats([chat('A', 'working')])
    t.talker.onChats([chat('A', 'done')])
    await t.group()
    t.talker.read()
    await vi.advanceTimersByTimeAsync(0)
    expect(t.said).toEqual(['A is finished.', 'One.'])
    expect(t.talker.reading).toBe(true)
    expect(t.box.talking).toBe(true)
  })

  it('stops at once for a recording', async () => {
    const t = setup()
    t.talker.read()
    await t.setQuiet('recording')
    expect(t.said).toEqual(['One.'])
    expect(t.box.talking).toBe(false)
  })

  it('stops at the next sentence when a meeting starts', async () => {
    const t = setup()
    t.talker.read()
    t.box.quiet = 'meeting'
    await t.finish()
    expect(t.said).toEqual(['One.'])
    expect(t.talker.reading).toBe(false)
  })

  it('shows why it says nothing', () => {
    const muted = setup()
    muted.box.quiet = 'muted'
    muted.talker.read()
    const empty = setup(null)
    empty.talker.read()
    const code = setup('```\nx\n```')
    code.talker.read()
    expect([...muted.notes, ...empty.notes, ...code.notes]).toEqual([
      'Kin is muted',
      'No answer to read yet',
      'No words to read in this answer'
    ])
    expect([...muted.said, ...empty.said, ...code.said]).toEqual([])
  })
})
