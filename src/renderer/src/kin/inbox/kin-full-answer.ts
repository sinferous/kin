// Kin inbox: the whole last message of a chat. The status row keeps only the first line of a
// structured chat, and only the first 8000 characters of a terminal chat; the question is at the end.
import { useAppStore } from '@/store'
import { getStructuredAgentSessionReadOwner } from '@/components/native-chat/session/structured/read/structured-agent-session-read-owner'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import { AGENT_STATUS_ASSISTANT_MESSAGE_MAX_LENGTH } from '../../../../shared/agent-status/contracts/agent-status-types'
import { latestStructuredAgentSessionReportedMessage } from '../../../../shared/agent-session/requests/structured-agent-session-latest-request'
import type { NativeChatMessage } from '../../../../shared/native-chat/native-chat-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { findKinChatPlace } from './kin-chat-place'

const READ_MS = 5000
const LAST_MESSAGES = 20

/** The text that the status row holds; '' when it is tool output or empty. */
export function kinRowAnswer(entry: AgentStatusEntry | undefined): string {
  const latest = entry?.lastAssistantMessageIsToolOutput ? '' : entry?.lastAssistantMessage
  return latest?.trim() || entry?.lastCompletedAssistantMessage?.trim() || ''
}

export async function readKinFullAnswer(paneKey: string): Promise<string> {
  const state = useAppStore.getState()
  const entry = state.agentStatusByPaneKey.get(paneKey)
  const short = kinRowAnswer(entry)
  const place = findKinChatPlace(state, paneKey)
  if (place?.target.kind === 'structured-session' && place.runtime) {
    return (await readStructured(place.target.sessionId, place.runtime)) || short
  }
  const session = entry?.providerSession
  if (
    short.length < AGENT_STATUS_ASSISTANT_MESSAGE_MAX_LENGTH - 1 ||
    !session?.id ||
    !entry?.agentType
  ) {
    return short
  }
  const read = await window.api.nativeChat
    .readSession(entry.agentType, session.id, LAST_MESSAGES, session.transcriptPath)
    .catch(() => null)
  return (read && 'messages' in read ? lastSaid(read.messages) : '') || short
}

function lastSaid(messages: readonly NativeChatMessage[]): string {
  const last = messages.findLast(
    (m) => m.role === 'assistant' && m.blocks.some((b) => b.type === 'text' && b.text.trim())
  )
  return (last?.blocks ?? [])
    .flatMap((b) => (b.type === 'text' ? [b.text] : []))
    .join('\n\n')
    .trim()
}

/** Opens the session for a moment, without marking it as read. */
function readStructured(sessionId: string, target: RuntimeClientTarget): Promise<string> {
  return new Promise((resolve) => {
    const owner = getStructuredAgentSessionReadOwner(sessionId, target)
    const release = owner.retain()
    let stopListening = (): void => {}
    let stopReading = (): void => {}
    let done = false
    const finish = (): void => {
      if (done) {
        return
      }
      done = true
      clearTimeout(timer)
      const { items } = owner.getSnapshot().state
      const text = latestStructuredAgentSessionReportedMessage(items, undefined, false)
      stopListening()
      stopReading()
      release()
      resolve(text.trim())
    }
    const timer = setTimeout(finish, READ_MS)
    const check = (): void => {
      if (owner.getSnapshot().current) {
        finish()
      }
    }
    stopListening = owner.subscribe(check)
    stopReading = owner.activate({
      getState: useAppStore.getState,
      subscribeRetryNow: () => () => {}
    })
    if (done) {
      stopListening()
      stopReading()
    } else {
      check()
    }
  })
}
