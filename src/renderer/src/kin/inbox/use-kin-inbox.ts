// Kin inbox: keeps the list of waiting chats up to date, and sends an answer only to the question
// that the user saw.
import { useEffect } from 'react'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import { chatPaneKeySessionId } from '../../../../shared/agent-session/view/chat-pane-address'
import {
  kinInboxRow,
  kinInboxRows,
  type KinInboxChat,
  type KinInboxRow
} from '../../../../shared/kin/kin-inbox-rows'
import { kinWorkspaceName } from '../voice/kin-voice-chat'
import { sendToKinChat, type KinSendResult } from './kin-chat-send'
import { kinRowAnswer, readKinFullAnswer } from './kin-full-answer'
import { useKinInboxStore } from './kin-inbox-store'

/** Whole last messages, by chat and turn. */
const answers = new Map<string, string>()
const reading = new Set<string>()
let queue: Promise<void> = Promise.resolve()

function turnOf(key: string, entry: AgentStatusEntry): string {
  return `${key}|${entry.stateStartedAt}`
}

/** The title that the user sees on the chat's tab. */
function tabTitle(state: AppState, key: string, entry: AgentStatusEntry): string | undefined {
  const id = chatPaneKeySessionId(key) ?? parsePaneKey(key)?.tabId
  const tab = state.unifiedTabsByWorktree[entry.worktreeId ?? '']?.find((t) => t.entityId === id)
  return tab?.customLabel || tab?.label || entry.terminalTitle
}

/** Workspace first: that is what the user looks for. A folder like "~" has only the chat's title. */
export function inboxName(workspace: string, title: string | undefined): string {
  if (!title || /[\\/]/.test(title)) {
    return workspace
  }
  return /\p{L}/u.test(workspace) ? `${workspace}: ${title}` : title
}

export function kinChatNameOf(state: AppState, key: string): string | null {
  const entry = state.agentStatusByPaneKey.get(key)
  return entry
    ? inboxName(kinWorkspaceName(state, entry.worktreeId), tabTitle(state, key, entry))
    : null
}

/** The user stopped it, or it was only cleared. */
export function isKinChatQuiet(entry: AgentStatusEntry): boolean {
  return Boolean(
    entry.interrupted || entry.sessionBoundary || entry.mainAgent?.outcome === 'cancellation'
  )
}

function chatOf(state: AppState, key: string, entry: AgentStatusEntry): KinInboxChat {
  const turn = turnOf(key, entry)
  if (entry.state === 'done' && !answers.has(turn)) {
    loadAnswer(key, turn)
  }
  return {
    key,
    name: inboxName(kinWorkspaceName(state, entry.worktreeId), tabTitle(state, key, entry)),
    state: entry.state,
    since: entry.stateStartedAt,
    // The first line of a structured chat is not enough to know what it asks.
    message: answers.get(turn) ?? (chatPaneKeySessionId(key) ? '' : kinRowAnswer(entry)),
    prompt: entry.interactivePrompt,
    tool: entry.toolName,
    old: entry.restoredUnconfirmed,
    quiet: isKinChatQuiet(entry)
  }
}

function chatsOf(state: AppState): KinInboxChat[] {
  return (
    [...state.agentStatusByPaneKey]
      // A helper reports to its own chat, not to you.
      .filter(([, entry]) => !entry.orchestration?.parentPaneKey)
      .map(([key, entry]) => chatOf(state, key, entry))
  )
}

/** What the chat asks the user, or null. Undefined while Kin still reads its last message. */
export function kinChatAsks(key: string): string | null | undefined {
  const state = useAppStore.getState()
  const entry = state.agentStatusByPaneKey.get(key)
  if (!entry) {
    return null
  }
  const row = kinInboxRow(chatOf(state, key, entry), Date.now())
  return entry.state === 'done' && !answers.has(turnOf(key, entry))
    ? undefined
    : (row?.line ?? null)
}

/** One at a time: many chats can be done at the start. */
function loadAnswer(key: string, turn: string): void {
  if (reading.has(turn)) {
    return
  }
  reading.add(turn)
  queue = queue.then(async () => {
    const text = await readKinFullAnswer(key).catch(() => '')
    reading.delete(turn)
    for (const old of answers.keys()) {
      if (old.startsWith(`${key}|`)) {
        answers.delete(old)
      }
    }
    answers.set(turn, text)
    refresh()
  })
}

function refresh(): void {
  const store = useKinInboxStore.getState()
  const rows = kinInboxRows(chatsOf(useAppStore.getState()), store.dismissed, Date.now())
  const seen = (list: readonly KinInboxRow[]): string =>
    list.map((row) => `${row.id} ${row.name}`).join('\n')
  if (seen(rows) !== seen(store.rows)) {
    useKinInboxStore.setState({ rows })
  }
}

/** Once per window (the top bar). */
export function useKinInboxWatch(): void {
  useEffect(() => {
    refresh()
    return useAppStore.subscribe((state, before) => {
      if (state.agentStatusByPaneKey !== before.agentStatusByPaneKey) {
        refresh()
      }
    })
  }, [])
}

/** The row as it is now; another id means that the chat moved on. */
export function isKinRowCurrent(row: KinInboxRow): boolean {
  const chat = chatsOf(useAppStore.getState()).find((c) => c.key === row.key)
  return chat !== undefined && kinInboxRow(chat, Date.now())?.id === row.id
}

export async function answerKinRow(
  row: KinInboxRow,
  text: string
): Promise<KinSendResult | 'moved'> {
  if (!isKinRowCurrent(row)) {
    return 'moved'
  }
  const result = await sendToKinChat(row.key, text)
  if (result === 'sent') {
    useKinInboxStore.getState().dismiss(row.id)
  }
  return result
}
