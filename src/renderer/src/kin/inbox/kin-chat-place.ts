// Kin inbox: where a chat lives (workspace, tab, terminal), found from its status row.
import type { AppState } from '@/store/types'
import type { AgentMessageTarget } from '@/lib/agent-session/messaging/agent-message-target'
import { structuredAgentSessionTargetForTab } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { chatPaneKeySessionId } from '../../../../shared/agent-session/view/chat-pane-address'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'

export type KinChatPlace = {
  paneKey: string
  worktreeId: string
  tabId: string
  target: AgentMessageTarget
  /** Terminal chats: the terminal that runs the agent; null when it is gone. */
  ptyId: string | null
  /** Structured chats: the runtime that holds the session. */
  runtime: RuntimeClientTarget | null
}

/** Null when the tab is closed: that ends the chat in Kin. The tab does not have to be in front. */
export function findKinChatPlace(state: AppState, paneKey: string): KinChatPlace | null {
  const sessionId = chatPaneKeySessionId(paneKey)
  if (sessionId) {
    for (const [worktreeId, tabs] of Object.entries(state.unifiedTabsByWorktree)) {
      const tab = tabs.find((t) => t.contentType === 'agent-session' && t.entityId === sessionId)
      if (tab) {
        return {
          paneKey,
          worktreeId,
          tabId: tab.id,
          target: { kind: 'structured-session', sessionId },
          ptyId: null,
          runtime: structuredAgentSessionTargetForTab(state, tab)
        }
      }
    }
    return null
  }
  const pane = parsePaneKey(paneKey)
  if (!pane) {
    return null
  }
  for (const [worktreeId, tabs] of Object.entries(state.tabsByWorktree)) {
    if (!tabs.some((t) => t.id === pane.tabId)) {
      continue
    }
    const bound = state.terminalLayoutsByTabId[pane.tabId]?.ptyIdsByLeafId?.[pane.leafId] ?? null
    return {
      paneKey,
      worktreeId,
      tabId: pane.tabId,
      target: { kind: 'terminal', tabId: pane.tabId, leafId: pane.leafId },
      ptyId: bound && state.ptyIdsByTabId[pane.tabId]?.includes(bound) ? bound : null,
      runtime: null
    }
  }
  return null
}

/** The chat that an agent session id belongs to (Iris and the night queue know only this id). */
export function findKinChatOfSession(state: AppState, sessionId: string): string | null {
  for (const [paneKey, entry] of state.agentStatusByPaneKey) {
    if (entry.providerSession?.id === sessionId || chatPaneKeySessionId(paneKey) === sessionId) {
      return paneKey
    }
  }
  return null
}
