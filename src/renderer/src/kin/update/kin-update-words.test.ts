import { describe, expect, it } from 'vitest'
import type { AppState } from '@/store/types'
import type { KinUpdateState } from '../../../../shared/kin/kin-update-types'
import { formatDayInText } from '../reminders/kin-reminder-time'
import {
  kinChangeGroups,
  kinFolderNote,
  kinUpdateStatus,
  workingKinChats
} from './kin-update-words'

const NOW = new Date(2026, 11, 24, 15, 0).getTime()

const state = (part: Partial<KinUpdateState> = {}): KinUpdateState => ({
  own: { builtAt: 1, commit: 'old' },
  supported: true,
  folder: 'D:/kin/dist',
  found: 'newer',
  next: { builtAt: 2, commit: 'new', changes: [] },
  step: 'idle',
  percent: 0,
  error: '',
  ...part
})

describe('the words of the update panel', () => {
  it('says when a build was made', () => {
    expect(formatDayInText(NOW, NOW)).toMatch(/^today, 3:00\sPM$/)
    expect(formatDayInText(NOW - 86_400_000, NOW)).toMatch(/^yesterday, /)
    expect(formatDayInText(NOW - 12 * 86_400_000, NOW)).toMatch(/12/)
    expect(formatDayInText(NOW - 12 * 86_400_000, NOW)).toMatch(/Dec/)
  })

  it('puts new things before repairs, and shows no more than eight', () => {
    const changes = Array.from({ length: 11 }, (_, i) => ({
      at: 100 - i,
      kind: i % 4 === 1 ? ('fix' as const) : ('new' as const),
      text: `Change ${i}`
    }))
    const { groups, more } = kinChangeGroups(changes)
    expect(groups).toEqual([
      { title: 'New', texts: [0, 2, 3, 4, 6, 7].map((i) => `Change ${i}`) },
      { title: 'Repaired', texts: ['Change 1', 'Change 5'] }
    ])
    expect(more).toBe(3)
    expect(kinChangeGroups([])).toEqual({ groups: [], more: 0 })
    expect(kinChangeGroups([changes[1]]).groups.map((g) => g.title)).toEqual(['Repaired'])
  })

  it('has one line for each step, and a fault comes first', () => {
    expect(kinUpdateStatus(state())).toContain('Your tabs come back')
    expect(kinUpdateStatus(state({ step: 'checking', percent: 42 }))).toBe('Checking the file… 42%')
    expect(kinUpdateStatus(state({ step: 'ready' }))).toContain('closes now')
    expect(kinUpdateStatus(state({ next: null }))).toContain('A new build may run now')
    expect(kinUpdateStatus(state({ next: null, error: 'Not complete.' }))).toBe('Not complete.')
  })

  it('says what is in the folder', () => {
    expect(kinFolderNote(state({ folder: '' }))).toMatch(/^Off\./)
    const notes = (['newer', 'same', 'no-installer', 'no-folder', 'unknown'] as const).map(
      (found) => kinFolderNote(state({ found }))
    )
    expect(new Set(notes).size).toBe(5)
  })

  it('names the chats that work, without helpers and old records', () => {
    const chat = (title: string, part: object = {}): object => ({
      state: 'working',
      stateStartedAt: 1,
      worktreeId: 'w1',
      terminalTitle: title,
      ...part
    })
    const app = {
      agentStatusByPaneKey: new Map(
        Object.entries({
          a: chat('Menu page'),
          b: chat('Done one', { state: 'done' }),
          c: chat('Asks', { state: 'waiting' }),
          d: chat('Helper', { orchestration: { parentPaneKey: 'a' } }),
          e: chat('From before', { restoredUnconfirmed: true }),
          f: chat('Price list')
        })
      ),
      unifiedTabsByWorktree: {},
      worktreesByRepo: {},
      repos: [],
      folderWorkspaces: [],
      projectGroups: []
    } as unknown as AppState
    const names = workingKinChats(app)
    expect(names).toHaveLength(2)
    expect(names[0]).toContain('Menu page')
    expect(names[1]).toContain('Price list')
  })
})
