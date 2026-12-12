// Kin: the projects shown on the collapsed sidebar rail, most recent first.
import type { Repo } from '../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../shared/worktree/types'

export type KinRailProject = {
  id: string
  name: string
  /** Two letters, as on the sidebar project icons ("HT" for Hotel Trishna). */
  initials: string
  color: string
  /** The workspace a click opens: the project's most recent one. */
  openId: string
  worktreeIds: string[]
}

export function kinInitials(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (words.length === 0) {
    return '?'
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase()
  }
  return (words[0][0] + words[1][0]).toUpperCase()
}

export function kinRailProjects(
  repos: readonly Pick<Repo, 'id' | 'displayName' | 'badgeColor'>[],
  worktreesByRepo: Readonly<Record<string, readonly Worktree[] | undefined>>
): KinRailProject[] {
  const out: (KinRailProject & { last: number })[] = []
  for (const repo of repos) {
    const live = (worktreesByRepo[repo.id] ?? []).filter((wt) => !wt.isArchived)
    if (live.length === 0) {
      continue
    }
    const recent = [...live].sort((a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0))
    out.push({
      id: repo.id,
      name: repo.displayName,
      initials: kinInitials(repo.displayName),
      color: repo.badgeColor ?? '',
      openId: recent[0].id,
      worktreeIds: live.map((wt) => wt.id),
      last: recent[0].lastActivityAt ?? 0
    })
  }
  out.sort((a, b) => b.last - a.last)
  return out.map(({ last: _last, ...p }) => p)
}
