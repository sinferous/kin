import { describe, expect, it } from 'vitest'
import type { Worktree } from '../../../../shared/worktree/types'
import { kinInitials, kinRailProjects } from './kin-rail-projects'

function wt(id: string, repoId: string, lastActivityAt: number, isArchived = false): Worktree {
  return { id, repoId, lastActivityAt, isArchived } as unknown as Worktree
}

describe('kinInitials', () => {
  it('takes two letters from one word, first letters from two words', () => {
    expect(kinInitials('misc')).toBe('MI')
    expect(kinInitials('Hotel Trishna')).toBe('HT')
    expect(kinInitials('sinferous/ondine')).toBe('SO')
    expect(kinInitials('  ')).toBe('?')
  })
})

describe('kinRailProjects', () => {
  it('lists projects with live workspaces, most recent first, opening the newest workspace', () => {
    const repos = [
      { id: 'a', displayName: 'Alpha', badgeColor: '#111' },
      { id: 'b', displayName: 'Beta', badgeColor: '' },
      { id: 'c', displayName: 'Gone', badgeColor: '' }
    ]
    const byRepo = {
      a: [wt('a1', 'a', 10), wt('a2', 'a', 30)],
      b: [wt('b1', 'b', 50)],
      c: [wt('c1', 'c', 99, true)]
    }
    const out = kinRailProjects(repos, byRepo)
    expect(out.map((p) => p.id)).toEqual(['b', 'a'])
    expect(out[1].openId).toBe('a2')
    expect(out[1].worktreeIds).toEqual(['a1', 'a2'])
    expect(out[1].initials).toBe('AL')
  })
})
