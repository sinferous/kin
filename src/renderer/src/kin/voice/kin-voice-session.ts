// Kin voice: one spoken message, from the key to the sent chat message.
// No DOM and no store here, so it is tested on its own; use-kin-voice.ts connects it.
import type { DictationState } from '../../../../shared/speech/speech-types'
import { appendDictationText } from '../../../../shared/speech/dictation/dictation-transcript-spacing'
import { isHeldVoiceText } from '../../../../shared/kin/kin-voice-hold'
import {
  KIN_VOICE_IDLE,
  type KinVoicePhase,
  type KinVoiceState
} from '../../../../shared/kin/kin-voice-types'

export const COUNTDOWN_MS = 3000
const NOTE_MS = 2500
const LONG_NOTE_MS = 5000

/** Why the words can't be sent by themselves now; null when they can. */
export type KinVoiceBlock =
  /** The box already has typed text: sending would send that too. */
  | 'draft'
  /** A plain terminal: Enter would run the words as a command. */
  | 'shell'
  /** The agent asked something: keys now would answer it. */
  | 'question'

export type KinVoiceChat = {
  name: string
  block: () => KinVoiceBlock | null
  /** Puts the words in the chat's box; false when the chat is gone. */
  insert: (text: string) => Promise<boolean>
  /** Presses Send; false when the words are still in the box after it. */
  send: () => Promise<boolean>
}

export type KinVoiceDeps = {
  /** Finds the chat and checks the speech model; a string is the reason it can't start. */
  prepare: () => Promise<KinVoiceChat | string>
  /** Starts a dictation whose words come to `onWords` instead of a text field. */
  startDictation: (chat: KinVoiceChat, onWords: (text: string) => boolean) => void
  stopDictation: () => void
  cancelDictation: () => void
  autoSend: () => boolean
  /** Spells client and project names right. */
  fixNames: (text: string) => string
  copy: (text: string) => Promise<void>
  publish: (state: KinVoiceState) => void
}

type Step = 'idle' | 'preparing' | 'recording' | 'countdown' | 'landing'

export class KinVoiceSession {
  private step: Step = 'idle'
  private run = 0
  private chat: KinVoiceChat | null = null
  private words = ''
  private live = ''
  /** The dictation really started: its `idle` before that is the old one. */
  private started = false
  private stopping = false
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly deps: KinVoiceDeps) {}

  get active(): boolean {
    return this.step !== 'idle'
  }

  /** The key: start, stop, or send now. */
  key(): void {
    if (this.step === 'idle') {
      void this.start()
    } else if (this.step === 'preparing') {
      this.cancel()
    } else if (this.step === 'recording') {
      this.deps.stopDictation()
    } else if (this.step === 'countdown') {
      void this.land(true)
    }
  }

  /** Esc. Nothing goes to the chat. */
  cancel(): void {
    if (this.step === 'idle' || this.step === 'landing') {
      return
    }
    const recording = this.step === 'recording'
    this.finish('cancelled', '')
    if (recording) {
      this.deps.cancelDictation()
    }
  }

  onLiveText(text: string): void {
    if (this.step === 'recording' && !this.stopping && text !== this.live) {
      this.live = text
      this.show('listening', text)
    }
  }

  onDictation(phase: DictationState): void {
    if (this.step !== 'recording') {
      return
    }
    if (phase === 'starting' || phase === 'listening') {
      this.started = true
      this.show('listening', this.live)
    } else if (!this.started) {
      // Still the end of an older dictation.
    } else if (phase === 'stopping') {
      this.stopping = true
      this.show('finishing', this.live)
    } else if (phase === 'error') {
      this.finish('error', 'Could not hear you. Open Kin to try again')
    } else if (!this.stopping) {
      // Straight from listening to idle: cancelled in Kin's own window.
      this.finish('cancelled', '')
    } else {
      // The last words land a moment after `idle`.
      const run = this.run
      setTimeout(() => this.run === run && this.heard(), 50)
    }
  }

  private async start(): Promise<void> {
    this.clearTimer()
    const run = ++this.run
    this.step = 'preparing'
    const chat = await this.deps.prepare().catch(() => 'Voice could not start')
    if (this.run !== run) {
      return
    }
    if (typeof chat === 'string') {
      this.finish('error', chat)
      return
    }
    this.step = 'recording'
    this.chat = chat
    this.words = ''
    this.live = ''
    this.started = false
    this.stopping = false
    this.deps.startDictation(chat, (text) => {
      if (this.run === run && this.step === 'recording') {
        this.words = appendDictationText(this.words, text)
        return true
      }
      // A retry in Kin's window after this message ended: a draft, never sent.
      void chat.insert(text)
      return true
    })
  }

  private heard(): void {
    this.words = this.deps.fixNames(this.words)
    if (!this.words.trim()) {
      this.finish('error', 'I heard nothing')
      return
    }
    if (!this.deps.autoSend() || isHeldVoiceText(this.words) || this.chat?.block()) {
      void this.land(false)
      return
    }
    this.step = 'countdown'
    this.show('countdown', this.words, COUNTDOWN_MS)
    this.timer = setTimeout(() => void this.land(true), COUNTDOWN_MS)
  }

  private async land(send: boolean): Promise<void> {
    const { chat, words } = this
    if (!chat) {
      return
    }
    this.clearTimer()
    this.step = 'landing'
    const block = chat.block()
    if (block === 'question') {
      await this.keep(words, 'This chat has a question for you')
      return
    }
    if (!(await chat.insert(words).catch(() => false))) {
      await this.keep(words, 'The chat is closed')
      return
    }
    if (!send || block) {
      this.finish('held', 'In the chat. Press Enter to send')
      return
    }
    if (await chat.send().catch(() => false)) {
      this.finish('sent', words)
    } else {
      this.finish('held', 'In the chat. Press Enter to send')
    }
  }

  /** The words can't go to the chat: keep them on the clipboard. */
  private async keep(words: string, why: string): Promise<void> {
    const copied = await this.deps.copy(words).then(
      () => true,
      () => false
    )
    this.finish('error', copied ? `${why}. Words copied` : why)
  }

  private finish(phase: KinVoicePhase, text: string): void {
    this.clearTimer()
    this.run += 1
    this.step = 'idle'
    this.show(phase, text)
    this.chat = null
    this.words = ''
    this.timer = setTimeout(
      () => this.deps.publish(KIN_VOICE_IDLE),
      phase === 'error' || phase === 'held' ? LONG_NOTE_MS : NOTE_MS
    )
  }

  private show(phase: KinVoicePhase, text: string, ms?: number): void {
    this.deps.publish({ phase, chat: this.chat?.name ?? '', text, ...(ms ? { ms } : {}) })
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }
}
