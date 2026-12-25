// Kin talk: when Kin speaks. Short updates about the chats, and the last answer read aloud.
// No DOM and no store here, so it is tested on its own; use-kin-talk.ts connects it. Nothing here
// can reach an agent: the words come from states and answers that Kin already has.
import type { KinTalkLines } from '../../../../shared/kin/kin-talk-lines'
import { speakableSentences } from '../../../../shared/kin/kin-talk-text'
import { KinTalkUpdates, type KinTalkChat } from '../../../../shared/kin/kin-talk-updates'

/** Chats that change in this time become one line. */
export const GROUP_MS = 1200

export type KinTalkQuiet = 'muted' | 'meeting' | 'recording'

export type KinTalkerDeps = {
  /** Why Kin must not make a sound now; null when it may. */
  quiet: () => KinTalkQuiet | null
  /** Speaks one sentence; ends when it is said, or right after `hush`. */
  say: (sentence: string) => Promise<void>
  hush: () => void
  lastAnswer: () => string | null
  /** The words for an update. */
  lines: Pick<KinTalkLines, 'line'>
  /** From just before the first word until the last one. */
  onTalking: (on: boolean) => void
  /** Shows why nothing is read. */
  note: (text: string) => void
}

export class KinTalker {
  private readonly updates: KinTalkUpdates
  private run = 0
  private step: 'silent' | 'grouping' | 'update' | 'reading' = 'silent'
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly deps: KinTalkerDeps) {
    this.updates = new KinTalkUpdates(deps.lines)
  }

  get reading(): boolean {
    return this.step === 'reading'
  }

  onChats(chats: readonly KinTalkChat[]): void {
    if (this.updates.update(chats)) {
      this.next()
    }
  }

  /** The key or the button: read the last answer, or stop. */
  read(): void {
    if (this.reading) {
      this.stop()
      return
    }
    const quiet = this.deps.quiet()
    if (quiet) {
      if (quiet !== 'recording') {
        this.deps.note(quiet === 'muted' ? 'Kin is muted' : 'Quiet: you are in a meeting')
      }
      return
    }
    const answer = this.deps.lastAnswer()
    const sentences = answer ? speakableSentences(answer) : []
    if (sentences.length === 0) {
      this.deps.note(answer ? 'No words to read in this answer' : 'No answer to read yet')
      return
    }
    void this.speak('reading', sentences)
  }

  /** A recording, a meeting or the mute button came or went. */
  onQuiet(): void {
    const quiet = this.deps.quiet()
    if (quiet) {
      this.stop()
    }
    this.next()
  }

  stop(): void {
    this.run += 1
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (this.step !== 'silent') {
      this.step = 'silent'
      this.deps.hush()
      this.deps.onTalking(false)
    }
  }

  /** Says what waits, unless Kin speaks already: then it follows. */
  private next(): void {
    const quiet = this.deps.quiet()
    if (quiet === 'muted' || quiet === 'meeting') {
      // Old news later is of no use.
      this.updates.clear()
    }
    if (quiet || this.step !== 'silent' || !this.updates.waiting) {
      return
    }
    this.step = 'grouping'
    this.deps.onTalking(true)
    this.timer = setTimeout(() => {
      this.timer = null
      const line = this.deps.quiet() ? null : this.updates.take()
      if (line) {
        void this.speak('update', [line])
      } else {
        this.stop()
      }
    }, GROUP_MS)
  }

  private async speak(step: 'update' | 'reading', sentences: string[]): Promise<void> {
    if (this.timer || this.step === 'update') {
      this.stop()
    }
    const run = ++this.run
    if (this.step === 'silent') {
      this.deps.onTalking(true)
    }
    this.step = step
    for (const sentence of sentences) {
      // A meeting can start in the middle of a long answer.
      if (this.deps.quiet()) {
        break
      }
      await this.deps.say(sentence).catch(() => {})
      if (this.run !== run) {
        return
      }
    }
    this.stop()
    this.next()
  }
}
