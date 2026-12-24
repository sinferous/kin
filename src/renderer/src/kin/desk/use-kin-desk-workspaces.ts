// Kin: the workspaces shown as top-bar tabs, most recent first.
import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store/index'
import type { AppState } from '@/store/types'
import {
  folderWorkspaceKey,
  worktreeWorkspaceKey
} from '../../../../shared/workspace/identity/workspace-scope'

export type KinDeskTab = {
  /** Id passed to activation (worktree id, or folder workspace key). */
  key: string
  /** Workspace key compared with the store's active workspace. */
  matchKey: string
  label: string
  unread: boolean
  lastActivityAt: number
  /** The project's badge colour (repo badgeColor); '' for folder workspaces. */
  color: string
  /** Open tabs in the workspace (chats, terminals, browser pages). */
  tabCount: number
}

const MAX_TABS = 7

type Workspaces = Pick<
  AppState,
  'worktreesByRepo' | 'folderWorkspaces' | 'repos' | 'tabsByWorktree'
>

/** Every open workspace, the most recent first. */
export function kinWorkspaces(state: Workspaces): KinDeskTab[] {
  const { worktreesByRepo, folderWorkspaces, repos, tabsByWorktree } = state
  const all: KinDeskTab[] = []
  const colorByRepo = new Map((repos ?? []).map((r) => [r.id, r.badgeColor ?? '']))
  for (const list of Object.values(worktreesByRepo ?? {})) {
    for (const wt of list ?? []) {
      if (wt.isArchived) {
        continue
      }
      all.push({
        key: wt.id,
        matchKey: worktreeWorkspaceKey(wt.id),
        label: wt.displayName || wt.path.split(/[\\/]/).pop() || wt.path,
        unread: wt.isUnread,
        lastActivityAt: wt.lastActivityAt ?? 0,
        color: colorByRepo.get(wt.repoId) ?? '',
        tabCount: tabsByWorktree?.[wt.id]?.length ?? 0
      })
    }
  }
  for (const fw of folderWorkspaces ?? []) {
    if (fw.isArchived) {
      continue
    }
    all.push({
      key: folderWorkspaceKey(fw.id),
      matchKey: folderWorkspaceKey(fw.id),
      label: fw.name || fw.folderPath,
      unread: false,
      lastActivityAt: fw.lastActivityAt ?? 0,
      color: '',
      tabCount: 0
    })
  }
  return all.sort((a, b) => b.lastActivityAt - a.lastActivityAt)
}

export function useKinDeskWorkspaces(): { tabs: KinDeskTab[]; activeKey: string | null } {
  const { worktreesByRepo, folderWorkspaces, activeKey, repos, tabsByWorktree } = useAppStore(
    useShallow((s) => ({
      worktreesByRepo: s.worktreesByRepo,
      folderWorkspaces: s.folderWorkspaces,
      activeKey: s.activeWorkspaceKey ?? null,
      repos: s.repos,
      tabsByWorktree: s.tabsByWorktree
    }))
  )
  const tabs = useMemo(() => {
    const all = kinWorkspaces({ worktreesByRepo, folderWorkspaces, repos, tabsByWorktree })
    const shown = all.slice(0, MAX_TABS)
    const active = all.find((tab) => tab.matchKey === activeKey)
    if (active && !shown.includes(active)) {
      shown[shown.length - 1] = active
    }
    return shown
  }, [worktreesByRepo, folderWorkspaces, activeKey, repos, tabsByWorktree])
  return { tabs, activeKey }
}
