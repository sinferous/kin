import { describe, expect, it } from 'vitest'
import { kinInboxRow, kinInboxRows, type KinInboxChat } from './kin-inbox-rows'

const NOW = 1_800_000_000_000
const chat = (more: Partial<KinInboxChat>): KinInboxChat => ({
  key: 'a',
  name: 'Site',
  state: 'done',
  since: NOW - 1000,
  message: 'Done.',
  ...more
})
const kindOf = (more: Partial<KinInboxChat>): string | undefined =>
  kinInboxRow(chat(more), NOW)?.wait.kind

describe('kinInboxRow', () => {
  it('has a row for each kind of wait', () => {
    expect(kindOf({ state: 'waiting', tool: 'AskUserQuestion' })).toBe('ask')
    expect(kindOf({ state: 'blocked', tool: 'Bash' })).toBe('ask')
    expect(kindOf({ message: 'Type `go` to start.' })).toBe('go')
    expect(kindOf({ message: 'Reply with OK-AB23.' })).toBe('code')
    expect(kindOf({ message: 'Which one do you want?' })).toBe('reply')
  })

  it('has no row for a chat that works, only reports, or was stopped', () => {
    expect(kindOf({ state: 'working', message: 'Type `go` to start.' })).toBeUndefined()
    expect(kindOf({ message: 'All done.' })).toBeUndefined()
    expect(kindOf({ message: 'Which one?', quiet: true })).toBeUndefined()
  })

  it('leaves out a question from before the restart and a wait older than a week', () => {
    expect(kindOf({ state: 'waiting', old: true })).toBeUndefined()
    expect(kindOf({ message: 'Which one?', old: true })).toBe('reply')
    expect(kindOf({ message: 'Which one?', since: NOW - 8 * 86_400_000 })).toBeUndefined()
  })

  it('tells a permission from a question', () => {
    const permission = (more: Partial<KinInboxChat>): unknown => kinInboxRow(chat(more), NOW)?.wait
    expect(permission({ state: 'blocked' })).toEqual({ kind: 'ask', permission: true })
    expect(permission({ state: 'waiting' })).toEqual({ kind: 'ask', permission: false })
    expect(permission({ state: 'waiting', tool: 'AskUserQuestion' })).toEqual({
      kind: 'ask',
      permission: false
    })
  })

  it('names the tool that asks for permission', () => {
    expect(kinInboxRow(chat({ state: 'waiting', tool: 'Bash' }), NOW)?.line).toBe(
      'Asks for permission: Bash'
    )
  })

  it('gets a new id for each new question in the same wait', () => {
    const one = kinInboxRow(chat({ state: 'waiting', tool: 'Bash', prompt: 'ls' }), NOW)
    const two = kinInboxRow(chat({ state: 'waiting', tool: 'Bash', prompt: 'rm x' }), NOW)
    expect(one?.id).not.toBe(two?.id)
  })
})

describe('kinInboxRows', () => {
  it('puts the longest wait first and leaves out dismissed rows', () => {
    const chats = [
      chat({ key: 'new', message: 'Which one?' }),
      chat({ key: 'old', message: 'Which one?', since: NOW - 5000 })
    ]
    const rows = kinInboxRows(chats, new Set(), NOW)
    expect(rows.map((r) => r.key)).toEqual(['old', 'new'])
    expect(kinInboxRows(chats, new Set([rows[0].id]), NOW).map((r) => r.key)).toEqual(['new'])
  })
})
