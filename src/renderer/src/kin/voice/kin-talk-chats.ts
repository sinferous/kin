// Kin talk: the chats as the talker needs them, and the full text of the last answer.
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { findStructuredAgentSessionReadOwner } from '@/components/native-chat/session/structured/read/structured-agent-session-read-owner-registry'
import { structuredAgentSessionIdOfDraftScope } from '@/components/native-chat/drafts/native-chat-draft-scope'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import { latestStructuredAgentSessionReportedMessage } from '../../../../shared/agent-session/requests/structured-agent-session-latest-request'
import {
  chatPaneKey,
  chatPaneKeySessionId
} from '../../../../shared/agent-session/view/chat-pane-address'
import type { KinTalkChat } from '../../../../shared/kin/kin-talk-updates'
import { kinWorkspaceName, lastKinChatScope } from './kin-voice-chat'

export function kinTalkChats(
  state: Pick<AppState, 'agentStatusByPaneKey' | 'worktreesByRepo' | 'folderWorkspaces'>
): KinTalkChat[] {
  const chats: KinTalkChat[] = []
  for (const [key, entry] of state.agentStatusByPaneKey) {
    // A row from before the start is not news, and a helper reports to its own chat, not to you.
    if (entry.restoredUnconfirmed || entry.orchestration?.parentPaneKey) {
      continue
    }
    const outcome = entry.mainAgent?.outcome
    chats.push({
      key,
      name: chatName(kinWorkspaceName(state, entry.worktreeId), entry.terminalTitle),
      state: entry.state,
      failed: outcome === 'failure' || outcome === 'interruption',
      quiet:
        entry.interrupted ||
        entry.sessionBoundary ||
        outcome === 'cancellation' ||
        outcome === 'superseded'
    })
  }
  return chats
}

const TITLE_WORDS = 5

/** The workspace's name; a chat in a folder like "~" goes by the first words of its title. */
export function chatName(workspace: string, title: string | undefined): string {
  if (/\p{L}/u.test(workspace) || !title || /[\\/]/.test(title)) {
    return workspace
  }
  const words = title
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .split(/\s+/)
    .slice(0, TITLE_WORDS)
    .join(' ')
    // Not "The chat 'make the logo a'".
    .replace(/(?:\s+(?:a|an|the|to|of|in|on|for|and|or|with|is|my|this))+$/i, '')
  return words ? `The chat "${words}"` : workspace
}

/** The last chat you used in Kin; else the one that changed last. */
export function lastKinAnswer(): string | null {
  const scope = lastKinChatScope()
  if (scope) {
    const sessionId = structuredAgentSessionIdOfDraftScope(scope)
    const answer = answerOf(sessionId ? chatPaneKey(sessionId) : scope)
    if (answer) {
      return answer
    }
  }
  const rows = [...useAppStore.getState().agentStatusByPaneKey].sort(
    ([, a], [, b]) => b.updatedAt - a.updatedAt
  )
  for (const [key] of rows) {
    const answer = answerOf(key)
    if (answer) {
      return answer
    }
  }
  return null
}

function answerOf(paneKey: string): string | null {
  const sessionId = chatPaneKeySessionId(paneKey)
  // The status row of this kind of chat holds only the first line of the answer.
  const owner = sessionId
    ? findStructuredAgentSessionReadOwner(sessionId, { kind: 'local' })
    : undefined
  const whole = owner
    ? latestStructuredAgentSessionReportedMessage(owner.getSnapshot().state.items, undefined, false)
    : ''
  return whole.trim() || rowAnswer(useAppStore.getState().agentStatusByPaneKey.get(paneKey))
}

function rowAnswer(entry: AgentStatusEntry | undefined): string | null {
  const latest = entry?.lastAssistantMessageIsToolOutput ? '' : entry?.lastAssistantMessage
  return latest?.trim() || entry?.lastCompletedAssistantMessage?.trim() || null
}
