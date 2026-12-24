import { describe, expect, it } from 'vitest'
import { KinTalkUpdates, type KinTalkChat } from './kin-talk-updates'

const chat = (key: string, state: KinTalkChat['state'], more: Partial<KinTalkChat> = {}) => ({
  key,
  name: key,
  state,
  ...more
})

function after(...steps: KinTalkChat[][]): string | null {
  const updates = new KinTalkUpdates()
  steps.forEach((step) => updates.update(step))
  return updates.take()
}

describe('KinTalkUpdates', () => {
  it.each([
    ['done', {}, 'Site is finished.'],
    ['done', { failed: true }, 'Site stopped with an error.'],
    ['waiting', {}, 'Site is waiting for you.'],
    ['blocked', {}, 'Site is waiting for you.'],
    ['done', { quiet: true }, null]
  ] as const)('says a chat that becomes %s %j', (state, more, line) => {
    expect(after([chat('Site', 'working')], [chat('Site', state, more)])).toBe(line)
  })
  it('says nothing for chats that are there at the start', () => {
    expect(after([chat('A', 'waiting'), chat('B', 'done')])).toBeNull()
  })
  it('says each change once', () => {
    const updates = new KinTalkUpdates()
    updates.update([chat('A', 'working')])
    expect(updates.update([chat('A', 'done')])).toBe(true)
    expect(updates.take()).toBe('A is finished.')
    expect(updates.update([chat('A', 'done')])).toBe(false)
    expect(updates.take()).toBeNull()
  })
  it('makes one line of changes that come together', () => {
    expect(
      after(
        [chat('A', 'working'), chat('B', 'working'), chat('C', 'working')],
        [chat('A', 'done'), chat('B', 'done'), chat('C', 'waiting')]
      )
    ).toBe('C is waiting for you. A and B are finished.')
  })
  it('counts when there are many', () => {
    const keys = ['A', 'B', 'C', 'D']
    expect(
      after(
        keys.map((k) => chat(k, 'working')),
        keys.map((k) => chat(k, 'done'))
      )
    ).toBe('4 chats are finished.')
  })
  it('drops a line that is not true any more', () => {
    expect(after([chat('A', 'working')], [chat('A', 'waiting')], [chat('A', 'working')])).toBeNull()
    expect(after([chat('A', 'working')], [chat('A', 'done')], [])).toBeNull()
  })
  it('says names as words', () => {
    const name = { name: 'summer-launch_v2' }
    expect(after([chat('A', 'working', name)], [chat('A', 'done', name)])).toBe(
      'summer launch v2 is finished.'
    )
    expect(after([chat('~', 'working')], [chat('~', 'done')])).toBe('A chat is finished.')
  })
})
