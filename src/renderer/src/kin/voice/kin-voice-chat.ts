// Kin voice: finds the chat that spoken words go to (the last one used in Kin), puts text in it
// and sends it. Works while Kin is behind other windows.
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import {
  captureInsertionTarget,
  insertText,
  pressDictationTerminalEnter,
  readFocusedInsertionTarget,
  type DictationInsertionTarget
} from '@/components/dictation/dictation-insertion-target'
import { nativeChatPrimaryComposer } from '@/components/native-chat/composer/focus/native-chat-composer-destination'
import { readNativeChatComposerDraft } from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import {
  folderWorkspaceKey,
  worktreeWorkspaceKey
} from '../../../../shared/workspace/identity/workspace-scope'
import { isTerminalLeafId, makePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import type { KinVoiceBlock, KinVoiceChat } from './kin-voice-session'

type ChatTarget = Extract<DictationInsertionTarget, { kind: 'composer' | 'terminal' }>
export type KinVoiceChatWithTarget = KinVoiceChat & {
  target: ChatTarget
  /** The workspace key of the chat. */
  workspace?: string | null
}

/** A draft goes through one editor render before Send reads it. */
const SETTLE_MS = 80
const SENT_CHECK_MS = 400

let last: { target: ChatTarget; name: string; workspace: string | null } | null = null

function isChat(target: DictationInsertionTarget | null): target is ChatTarget {
  return target?.kind === 'composer' || target?.kind === 'terminal'
}

function elementOf(target: ChatTarget): HTMLElement {
  return target.kind === 'composer' ? target.root : target.pane
}

/** The name of a workspace, by its id or its key; '' when there is none. */
export function kinWorkspaceName(
  s: Pick<AppState, 'worktreesByRepo' | 'folderWorkspaces'>,
  id: string | null | undefined
): string {
  if (!id) {
    return ''
  }
  for (const list of Object.values(s.worktreesByRepo ?? {})) {
    const found = list?.find((wt) => wt.id === id || worktreeWorkspaceKey(wt.id) === id)
    if (found) {
      return found.displayName || found.path.split(/[\\/]/).pop() || ''
    }
  }
  const folder = s.folderWorkspaces?.find((fw) => fw.id === id || folderWorkspaceKey(fw.id) === id)
  return folder?.name || folder?.folderPath.split(/[\\/]/).pop() || ''
}

function activeWorkspace(): { name: string; workspace: string | null } {
  const s = useAppStore.getState()
  return {
    name: kinWorkspaceName(s, s.activeWorkspaceKey),
    workspace: s.activeWorkspaceKey ?? null
  }
}

/** Remembers the chat each time one gets the focus. */
export function followLastKinChat(): () => void {
  const remember = (): void => {
    const target = readFocusedInsertionTarget()
    if (isChat(target)) {
      last = { target, ...activeWorkspace() }
    }
  }
  document.addEventListener('focusin', remember)
  return () => document.removeEventListener('focusin', remember)
}

/** The last chat used in Kin: its draft scope (a pane key, or a session for the newer chats). */
export function lastKinChatScope(): string | null {
  if (!last || !elementOf(last.target).isConnected) {
    return null
  }
  if (last.target.kind === 'composer') {
    const box =
      last.target.root.closest<HTMLElement>('[data-native-chat-composer-scope]') ??
      last.target.root.querySelector<HTMLElement>('[data-native-chat-composer-scope]')
    return box?.dataset.nativeChatComposerScope || null
  }
  const leaf = last.target.pane.dataset.leafId ?? ''
  return isTerminalLeafId(leaf) ? makePaneKey(last.target.tabId, leaf) : null
}

export function findKinVoiceChat(): KinVoiceChatWithTarget | null {
  const focused = captureInsertionTarget()
  if (isChat(focused)) {
    last = { target: focused, ...activeWorkspace() }
  }
  if (!last || !elementOf(last.target).isConnected) {
    last = null
    return null
  }
  const { target, name, workspace } = last
  const chat = target.kind === 'composer' ? composerChat(target, name) : terminalChat(target, name)
  return { ...chat, workspace }
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

function composerChat(
  target: Extract<ChatTarget, { kind: 'composer' }>,
  name: string
): KinVoiceChatWithTarget {
  // Read each time: a chat gets a new draft scope when its first message starts a session.
  const composer = () => nativeChatPrimaryComposer(target.root)
  const draft = (): string => {
    const scope = composer()?.scopeKey
    return scope ? readNativeChatComposerDraft(scope).text.trim() : ''
  }
  return {
    target,
    name,
    block: (): KinVoiceBlock | null => (composer() ? (draft() ? 'draft' : null) : 'question'),
    insert: (text) => (target.root.isConnected ? insertText(text, target) : Promise.resolve(false)),
    send: async () => {
      await wait(SETTLE_MS)
      const submit = composer()?.handle.submit
      if (!submit || !draft()) {
        return false
      }
      submit()
      await wait(SENT_CHECK_MS)
      return !draft()
    }
  }
}

function terminalChat(
  target: Extract<ChatTarget, { kind: 'terminal' }>,
  name: string
): KinVoiceChatWithTarget {
  const leaf = target.pane.dataset.leafId ?? ''
  const paneKey = isTerminalLeafId(leaf) ? makePaneKey(target.tabId, leaf) : null
  const block = (): KinVoiceBlock | null => {
    const agent = paneKey ? useAppStore.getState().agentStatusByPaneKey.get(paneKey) : undefined
    if (!agent) {
      return 'shell'
    }
    return agent.state === 'waiting' || agent.state === 'blocked' ? 'question' : null
  }
  return {
    target,
    name,
    block,
    // The space keeps a second message apart from words that still wait here.
    insert: (text) => insertText(`${text} `, target),
    send: async () => {
      await pressDictationTerminalEnter(target, () => block() === null)
      return block() === null
    }
  }
}
