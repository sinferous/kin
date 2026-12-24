// Kin inbox: answers a question or a permission of a chat, with the same card as in the chat.
import { useCallback, useEffect, useRef } from 'react'
import { useAppStore } from '@/store'
import { useStructuredAgentSessionRead } from '@/components/native-chat/session/structured/read/use-structured-agent-session-read'
import { useStructuredAgentSessionMutate } from '@/components/native-chat/session/structured/writes/use-structured-agent-session-mutate'
import { useStructuredPromptResponseHold } from '@/components/native-chat/prompts/use-structured-prompt-response-hold'
import {
  cancelStructuredAgentSessionPrompt,
  respondToStructuredAgentSessionPrompt
} from '@/components/native-chat/prompts/structured-agent-session-prompt-response'
import { NativeChatStructuredPromptCard } from '@/components/native-chat/prompts/NativeChatStructuredPromptCard'
import { NativeChatInteractiveCard } from '@/components/native-chat/prompts/NativeChatInteractiveCard'
import { useNativeChatInteractiveSend } from '@/components/native-chat/session/terminal/send/use-native-chat-interactive-send'
import {
  pendingStructuredSessionPrompts,
  type StructuredPromptItem
} from '../../../../shared/agent-session/view/structured-agent-session-message-projection'
import type { AgentSessionPromptResponse } from '../../../../shared/agent-session/requests/prompts/agent-session-question-answer'
import { parseInteractivePrompt } from '../../../../shared/native-chat/input/native-chat-interactive-prompt'
import { nativeChatAskRequiresTerminal } from '../../../../shared/native-chat/native-chat-agent-support'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { AgentType } from '../../../../shared/agent-status/contracts/agent-status-types'
import { findKinChatPlace } from './kin-chat-place'
import { openKinChat } from './kin-chat-send'

export function KinAskCard(props: { paneKey: string; onDone: () => void }): React.JSX.Element {
  const place = findKinChatPlace(useAppStore.getState(), props.paneKey)
  if (place?.target.kind === 'structured-session' && place.runtime) {
    return <StructuredAsk sessionId={place.target.sessionId} target={place.runtime} />
  }
  return place?.ptyId ? (
    <TerminalAsk paneKey={props.paneKey} ptyId={place.ptyId} onDone={props.onDone} />
  ) : (
    <InChatOnly paneKey={props.paneKey} />
  )
}

function InChatOnly(props: { paneKey: string }): React.JSX.Element {
  return (
    <div className="kin-inbox-actions">
      <span className="kin-inbox-note">You can answer this one only in the chat.</span>
      <button type="button" className="kin-btn" onClick={() => openKinChat(props.paneKey)}>
        Open the chat
      </button>
    </div>
  )
}

function StructuredAsk(props: {
  sessionId: string
  target: RuntimeClientTarget
}): React.JSX.Element {
  const { sessionId, target } = props
  const read = useStructuredAgentSessionRead({
    sessionId,
    target,
    isVisible: true,
    isViewed: false
  })
  const stateRef = useRef(read.state)
  useEffect(() => {
    stateRef.current = read.state
  }, [read.state])
  const { admit } = useStructuredAgentSessionMutate({ sessionId, target, stateRef })
  const respond = useCallback(
    (item: StructuredPromptItem, response: AgentSessionPromptResponse) =>
      respondToStructuredAgentSessionPrompt({ item, response, action: admit() }),
    [admit]
  )
  const promptResponse = useStructuredPromptResponseHold(respond)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [prompt] = pendingStructuredSessionPrompts({
    journalItems: read.state.items,
    currentRequests: read.state.currentRequests,
    actionablePromptIds: read.state.actionablePromptIds
  })
  if (!prompt) {
    return (
      <p className="kin-inbox-note">
        {read.readCurrent ? 'This question is answered.' : 'Reading the question…'}
      </p>
    )
  }
  return (
    <div className="kin-inbox-card" data-native-chat-prompt-scope="">
      <NativeChatStructuredPromptCard
        key={`${prompt.itemId}:${prompt.revision}`}
        prompt={prompt}
        promptResponse={promptResponse}
        onCancel={() =>
          void cancelStructuredAgentSessionPrompt(admit(), undefined, {
            itemId: prompt.itemId,
            expectedRevision: prompt.revision
          })
        }
        shouldFocus={false}
        answerInputRef={inputRef}
      />
    </div>
  )
}

function TerminalAsk(props: {
  paneKey: string
  ptyId: string
  onDone: () => void
}): React.JSX.Element {
  const entry = useAppStore((s) => s.agentStatusByPaneKey.get(props.paneKey))
  const agent = (entry?.agentType ?? 'claude') as AgentType
  const send = useNativeChatInteractiveSend(props.paneKey, props.ptyId, agent)
  const card = entry ? parseInteractivePrompt(entry.interactivePrompt, entry.toolName, agent) : null
  if (!card) {
    return <InChatOnly paneKey={props.paneKey} />
  }
  return (
    <div className="kin-inbox-card" data-native-chat-prompt-scope="">
      <NativeChatInteractiveCard
        card={card}
        send={send}
        onDismiss={props.onDone}
        requiresTerminal={nativeChatAskRequiresTerminal(agent)}
        onAnswerInTerminal={() => openKinChat(props.paneKey)}
      />
    </div>
  )
}
