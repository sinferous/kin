// Kin: open, split, focus and close panes beside the chat that owns the Pane button.
import { useAppStore } from '@/store'
import type { TabSplitDirection } from '@/store/slices/tabs/tabs-slice-contract'
import { openNewTerminalTabInWorkspace } from '@/store/terminals/tabs/creation/terminal-active-workspace-creation'
import { showClientCreationActionError } from '@/lib/workspace/creation/surface-policy/client-creation-action-error'
import { dispatchWorkspaceTabCommand } from '@/lib/workspace/tabs/workspace-tab-commands'
import { captureWorkspaceEmptiedReaction } from '@/lib/workspace/tabs/close/workspace-emptied-reaction'

export type KinPaneScope = { worktreeId: string; groupId: string }

export type KinPaneSummary = {
  groupId: string
  label: string
  tabCount: number
  isOwn: boolean
  isFocused: boolean
}

/** The pane group the button sits in, read from the page; the focused group otherwise. */
export function resolveKinPaneScope(from: Element | null): KinPaneScope | null {
  const state = useAppStore.getState()
  const groupId =
    from?.closest<HTMLElement>('[data-tab-group-body-id]')?.dataset.tabGroupBodyId ?? null
  if (groupId) {
    for (const [worktreeId, groups] of Object.entries(state.groupsByWorktree)) {
      if (groups.some((group) => group.id === groupId)) {
        return { worktreeId, groupId }
      }
    }
  }
  const worktreeId = state.activeWorktreeId
  const activeGroupId = worktreeId ? state.activeGroupIdByWorktree[worktreeId] : null
  return worktreeId && activeGroupId ? { worktreeId, groupId: activeGroupId } : null
}

/** The title the tab strip shows for the pane's active tab (live terminal and page titles). */
function shownTabTitle(groupId: string): string | null {
  const strip = document.querySelector(`[data-tab-group-strip-id="${CSS.escape(groupId)}"]`)
  const tab =
    strip?.querySelector<HTMLElement>('[data-tab-title][data-active="true"]') ??
    strip?.querySelector<HTMLElement>('[data-tab-title]')
  const title = tab?.dataset.tabTitle?.trim()
  return title ? title : null
}

export function listKinPanes(scope: KinPaneScope): KinPaneSummary[] {
  const state = useAppStore.getState()
  const groups = state.groupsByWorktree[scope.worktreeId] ?? []
  const tabs = state.unifiedTabsByWorktree[scope.worktreeId] ?? []
  const focusedId = state.activeGroupIdByWorktree[scope.worktreeId]
  return groups.map((group) => {
    const own = tabs.filter((tab) => tab.groupId === group.id)
    const active = own.find((tab) => tab.id === group.activeTabId) ?? own[0]
    return {
      groupId: group.id,
      label:
        shownTabTitle(group.id) ?? (active ? (active.customLabel ?? active.label) : 'Empty pane'),
      tabCount: own.length,
      isOwn: group.id === scope.groupId,
      isFocused: group.id === focusedId
    }
  })
}

export function openKinTerminalBeside(scope: KinPaneScope, direction: TabSplitDirection): void {
  void openNewTerminalTabInWorkspace(useAppStore.getState, scope.worktreeId, scope.groupId, {
    sourceGroupId: scope.groupId,
    splitDirection: direction
  }).catch(showClientCreationActionError)
}

export function openKinBrowserBeside(scope: KinPaneScope, direction: TabSplitDirection): void {
  void useAppStore
    .getState()
    .openNewBrowserTabInActiveWorkspace(scope.groupId, direction)
    .catch(showClientCreationActionError)
}

export function openKinMarkdownBeside(scope: KinPaneScope, direction: TabSplitDirection): void {
  const state = useAppStore.getState()
  const newGroupId = state.createEmptySplitGroup(scope.worktreeId, scope.groupId, direction)
  if (!newGroupId) {
    return
  }
  void state.openNewMarkdownInActiveWorkspace(newGroupId).catch(showClientCreationActionError)
}

/** An empty pane with the upstream picker (agents, files, terminal, browser). */
export function openKinPickerBeside(scope: KinPaneScope, direction: TabSplitDirection): void {
  useAppStore
    .getState()
    .createEmptySplitGroup(scope.worktreeId, scope.groupId, direction, { landing: true })
}

export function focusKinPane(scope: KinPaneScope, groupId: string): void {
  useAppStore.getState().focusGroup(scope.worktreeId, groupId)
}

/** Closes every tab in the pane, then the pane (same steps as the pane's own close button). */
export function closeKinPane(scope: KinPaneScope, groupId: string): void {
  const whenEmptied = captureWorkspaceEmptiedReaction(scope.worktreeId)
  const state = useAppStore.getState()
  const items = (state.unifiedTabsByWorktree[scope.worktreeId] ?? []).filter(
    (item) => item.groupId === groupId
  )
  for (const item of items) {
    dispatchWorkspaceTabCommand({
      type: 'close',
      target: { kind: 'tab', worktreeId: scope.worktreeId, tabId: item.id },
      skipEmptyCheck: true
    })
  }
  useAppStore.getState().closeEmptyGroup(scope.worktreeId, groupId)
  whenEmptied()
}

export function closeOtherKinPanes(scope: KinPaneScope): void {
  for (const pane of listKinPanes(scope)) {
    if (!pane.isOwn) {
      closeKinPane(scope, pane.groupId)
    }
  }
}
