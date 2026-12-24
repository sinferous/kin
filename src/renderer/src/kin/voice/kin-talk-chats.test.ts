import { describe, expect, it, vi } from 'vitest'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'

vi.mock('@/store', () => ({ useAppStore: { getState: () => ({}) } }))
vi.mock('./kin-voice-chat', () => ({
  kinWorkspaceName: (_state: unknown, id: string) => id,
  lastKinChatScope: () => null
}))
const { chatName, kinTalkChats } = await import('./kin-talk-chats')

const rows = (...entries: Partial<AgentStatusEntry>[]) =>
  kinTalkChats({
    agentStatusByPaneKey: new Map(
      entries.map((entry, i) => [`pane${i}`, { state: 'done', worktreeId: 'Site', ...entry }])
    ),
    worktreesByRepo: {},
    folderWorkspaces: []
  } as never)
const done = (outcome: string) => ({ state: 'done', outcome, stateStartedAt: 0 }) as never

describe('kinTalkChats', () => {
  it('knows a failed turn from a finished one and a stopped one', () => {
    expect(
      rows(
        { mainAgent: done('success') },
        { mainAgent: done('failure') },
        { mainAgent: done('cancellation') },
        { interrupted: true },
        { sessionBoundary: true }
      ).map(({ failed, quiet }) => [Boolean(failed), Boolean(quiet)])
    ).toEqual([
      [false, false],
      [true, false],
      [false, true],
      [false, true],
      [false, true]
    ])
  })

  it('leaves out old rows and helpers of another chat', () => {
    const helper = { orchestration: { taskId: 't', dispatchId: 'd', parentPaneKey: 'pane9' } }
    expect(rows({ restoredUnconfirmed: true }, helper)).toEqual([])
  })
})

describe('chatName', () => {
  it.each([
    ['Site', 'Please make the logo bigger', 'Site'],
    ['~', '✳ Please make the logo a little bigger', 'The chat "Please make the logo"'],
    ['~', 'C:\\Windows\\cmd.exe', '~'],
    ['', undefined, '']
  ])('%j with title %j is %j', (workspace, title, name) =>
    expect(chatName(workspace, title)).toBe(name)
  )
})
