// Kin inbox: the list "Waiting for you", made from the chats' status rows.
import { kinWaitLine, kinWaitOfMessage, type KinWait } from './kin-wait'

export type KinInboxChat = {
  key: string
  name: string
  state: string
  /** When the chat got into this state. */
  since: number
  /** The last message; '' when it is not known (yet). */
  message: string
  /** The open question or permission, as the agent reported it. */
  prompt?: string
  /** The tool that waits for a permission. */
  tool?: string
  /** A row from before the restart: its question may be gone. */
  old?: boolean
  /** The user stopped it, or it was only cleared. */
  quiet?: boolean
}

export type KinInboxRow = {
  /** Changes with each new turn and each new question, so an old answer never fits a new one. */
  id: string
  key: string
  name: string
  since: number
  wait: KinWait
  line: string
  message: string
}

/** Older waits are history, not work. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

function shortHash(text: string): string {
  let hash = 0
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0
  }
  return (hash >>> 0).toString(36)
}

export function kinInboxRow(chat: KinInboxChat, now: number): KinInboxRow | null {
  if (now - chat.since > MAX_AGE_MS) {
    return null
  }
  const base = { key: chat.key, name: chat.name, since: chat.since, message: chat.message }
  if (chat.state === 'waiting' || chat.state === 'blocked') {
    if (chat.old) {
      return null
    }
    // Structured chats: `blocked` is a permission, `waiting` a question. Terminal chats name the tool.
    const permission = chat.tool ? !/question|ask|input/i.test(chat.tool) : chat.state === 'blocked'
    return {
      ...base,
      id: `${chat.key}|${chat.since}|${shortHash(`${chat.tool ?? ''}|${chat.prompt ?? ''}`)}`,
      wait: { kind: 'ask', permission },
      line: !permission
        ? 'Asks you a question'
        : chat.tool
          ? `Asks for permission: ${chat.tool}`
          : 'Asks for your permission'
    }
  }
  if (chat.state !== 'done' || chat.quiet) {
    return null
  }
  const wait = kinWaitOfMessage(chat.message)
  return wait
    ? {
        ...base,
        id: `${chat.key}|${chat.since}|${shortHash(chat.message)}`,
        wait,
        line: kinWaitLine(chat.message)
      }
    : null
}

/** The chat that waits the longest comes first. */
export function kinInboxRows(
  chats: readonly KinInboxChat[],
  dismissed: ReadonlySet<string>,
  now: number
): KinInboxRow[] {
  return chats
    .flatMap((chat) => kinInboxRow(chat, now) ?? [])
    .filter((row) => !dismissed.has(row.id))
    .sort((a, b) => a.since - b.since)
}
