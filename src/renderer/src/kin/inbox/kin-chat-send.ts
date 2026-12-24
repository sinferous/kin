// Kin inbox: sends text to a chat whose tab may be closed or behind others, and opens a chat.
import { useAppStore } from '@/store'
import { requestBackgroundTerminalWorktreeMount } from '@/components/terminal/workspace-mounting/background-terminal-worktree-mount'
import { sendMessageToAgent } from '@/lib/agent-session/messaging/agent-message-send'
import { activateStructuredAgentSessionTab } from '@/lib/agent-session/structured-agent-session-tab-activation'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { activateTabAndFocusPane } from '@/lib/workspace/tabs/activate-tab-and-focus-pane'
import { findKinChatPlace, type KinChatPlace } from './kin-chat-place'

export type KinSendResult = 'sent' | 'unsure' | 'gone' | 'busy' | 'failed'

/** What Kin says when a text did not arrive. */
export const KIN_SEND_NOTES: Record<Exclude<KinSendResult, 'sent'>, string> = {
  unsure: 'Kin could not confirm that the text arrived. Look in the chat before you send it again.',
  gone: 'This chat is closed. Open its workspace to continue it.',
  busy: 'This chat waits for an answer to a question first.',
  failed: 'The text did not arrive. Open the chat and send it there.'
}

const WAKE_MS = 12_000
const WAKE_STEP_MS = 400

type SendResult = Awaited<ReturnType<typeof sendMessageToAgent>>

/**
 * After a start of Kin, a terminal that was not opened yet is not connected. Kin connects it in the
 * background and tries again. "no-inventory-match" comes before any text is sent, so the text cannot
 * arrive twice.
 */
async function sendAndWake(place: KinChatPlace, text: string): Promise<SendResult> {
  const send = (): Promise<SendResult> =>
    sendMessageToAgent({ worktreeId: place.worktreeId, target: place.target, prompt: text })
  let result = await send()
  if (place.target.kind !== 'terminal' || result.code !== 'no-inventory-match') {
    return result
  }
  requestBackgroundTerminalWorktreeMount({ worktreeId: place.worktreeId, tabIds: [place.tabId] })
  const end = Date.now() + WAKE_MS
  while (result.code === 'no-inventory-match' && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, WAKE_STEP_MS))
    result = await send()
  }
  return result
}

export async function sendToKinChat(paneKey: string, text: string): Promise<KinSendResult> {
  const place = findKinChatPlace(useAppStore.getState(), paneKey)
  if (!place) {
    return 'gone'
  }
  try {
    const result = await sendAndWake(place, text)
    switch (result.status) {
      case 'sent':
        return 'sent'
      case 'unconfirmed':
      case 'partial-submit-failed':
        return 'unsure'
      case 'permission':
      case 'approval-unseen':
        return 'busy'
      case 'no-active-terminal':
      case 'no-agent':
        return 'gone'
      default:
        return 'failed'
    }
  } catch (error) {
    console.warn('[kin-inbox] could not send to a chat:', error)
    return 'failed'
  }
}

/** Shows the chat; false when it has no tab any more. */
export function openKinChat(paneKey: string): boolean {
  const place = findKinChatPlace(useAppStore.getState(), paneKey)
  if (!place || activateAndRevealWorkspace(place.worktreeId) === false) {
    return false
  }
  if (place.target.kind === 'terminal') {
    activateTabAndFocusPane(place.tabId, place.target.leafId, { flashFocusedPane: true })
    return true
  }
  return activateStructuredAgentSessionTab({
    worktreeId: place.worktreeId,
    tabId: place.tabId,
    flashPane: true
  })
}
