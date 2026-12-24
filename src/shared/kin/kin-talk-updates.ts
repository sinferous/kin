// Kin talk: one short line when a chat finishes, needs the person, or fails. The line is made
// here from the chat's state and name; no agent is asked, so it uses no tokens.

import { isSecretSentence } from './kin-talk-text'

export type KinTalkKind = 'done' | 'waiting' | 'failed'
export type KinTalkChat = {
  /** One agent in one pane. */
  key: string
  /** The chat's workspace name. */
  name: string
  state: 'working' | 'waiting' | 'blocked' | 'done'
  /** The turn ended with an error. */
  failed?: boolean
  /** Stopped by the person, or a session that opened or closed: nothing to say. */
  quiet?: boolean
}

const MAX_NAME = 60

export class KinTalkUpdates {
  private states = new Map<string, KinTalkChat['state']>()
  private pending = new Map<string, { name: string; kind: KinTalkKind }>()

  /** All chats as they are now. True when there is something new to say. */
  update(chats: readonly KinTalkChat[]): boolean {
    const next = new Map<string, KinTalkChat['state']>()
    for (const chat of chats) {
      const was = this.states.get(chat.key)
      next.set(chat.key, chat.state)
      // First seen (Kin just started, or an old chat came back): only later changes count.
      if (was === undefined || was === chat.state) {
        continue
      }
      const kind = kindOf(chat, was)
      if (kind) {
        this.pending.set(chat.key, { name: chat.name, kind })
      } else {
        // It went on by itself, or the person answered: the old line is not true any more.
        this.pending.delete(chat.key)
      }
    }
    for (const key of this.pending.keys()) {
      if (!next.has(key)) {
        this.pending.delete(key)
      }
    }
    this.states = next
    return this.waiting
  }

  /** Something is not said yet. */
  get waiting(): boolean {
    return this.pending.size > 0
  }

  /** The line for all that happened since the last one; null when there is none. */
  take(): string | null {
    const all = [...this.pending.values()]
    this.pending.clear()
    const line = (['failed', 'waiting', 'done'] as const)
      .map((kind) =>
        sentence(
          kind,
          all.filter((item) => item.kind === kind).map((i) => i.name)
        )
      )
      .filter(Boolean)
      .join(' ')
    return line || null
  }

  /** Forget what waits to be said (muted, in a meeting). */
  clear(): void {
    this.pending.clear()
  }
}

function kindOf(chat: KinTalkChat, was: KinTalkChat['state']): KinTalkKind | null {
  if (chat.state === 'waiting' || chat.state === 'blocked') {
    return was === 'waiting' || was === 'blocked' ? null : 'waiting'
  }
  if (chat.state === 'done' && !chat.quiet) {
    return chat.failed ? 'failed' : 'done'
  }
  return null
}

function sentence(kind: KinTalkKind, names: string[]): string {
  if (names.length === 0) {
    return ''
  }
  const spoken = [...new Set(names.map(spokenName))]
  const many = spoken.length > 1
  const who =
    spoken.length > 3
      ? `${names.length} chats`
      : spoken.length > 1
        ? `${spoken.slice(0, -1).join(', ')} and ${spoken.at(-1)}`
        : spoken[0]
  switch (kind) {
    case 'done':
      return `${who} ${many ? 'are' : 'is'} finished.`
    case 'waiting':
      return `${who} ${many ? 'are' : 'is'} waiting for you.`
    case 'failed':
      return `${who} stopped with an error.`
  }
}

/** A name that looks like a key is not said. "summer-launch_v2" is said as "summer launch v2"; a name with no letters is "A chat". */
function spokenName(name: string): string {
  if (isSecretSentence(name)) {
    return 'A chat'
  }
  const spoken = name
    .replace(/[-_/\\.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME)
  return /\p{L}/u.test(spoken) ? spoken : 'A chat'
}
