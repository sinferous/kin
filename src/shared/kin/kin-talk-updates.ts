// Kin talk: one short line when a chat finishes, needs the person, or fails. The line is made
// here from the chat's state and name; no agent is asked, so it uses no tokens.

import type { KinTalkKind, KinTalkLines } from './kin-talk-lines'
import { isSecretSentence } from './kin-talk-text'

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

  constructor(private readonly lines: Pick<KinTalkLines, 'line'>) {}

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
    const said: string[] = []
    for (const kind of ['failed', 'waiting', 'done'] as const) {
      const names = all.filter((item) => item.kind === kind).map((item) => item.name)
      if (names.length > 0) {
        said.push(this.lines.line(kind, subject(names), said.length === 0))
      }
    }
    return said.join(' ') || null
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

function subject(names: string[]): { who: string; many: boolean } {
  const spoken = [...new Set(names.map(spokenName))]
  const who =
    spoken.length > 3
      ? `${names.length} chats`
      : spoken.length > 1
        ? `${spoken.slice(0, -1).join(', ')} and ${spoken.at(-1)}`
        : spoken[0]
  return { who, many: spoken.length > 1 }
}

/** A name that looks like a key is not said. "summer-launch_v2" is said as "summer launch v2"; a name with no letters is "a chat". */
function spokenName(name: string): string {
  if (isSecretSentence(name)) {
    return 'a chat'
  }
  const spoken = name
    .replace(/[-_/\\.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME)
  return /\p{L}/u.test(spoken) ? spoken : 'a chat'
}
