import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { KinVoiceState } from '../../../../shared/kin/kin-voice-types'
import {
  COUNTDOWN_MS,
  KinVoiceSession,
  type KinVoiceBlock,
  type KinVoiceChat
} from './kin-voice-session'

function setup(options: { block?: KinVoiceBlock | null; autoSend?: boolean; gone?: boolean } = {}) {
  const shown: KinVoiceState[] = []
  let block = options.block ?? null
  let onWords: (text: string) => boolean = () => false
  const chat = {
    name: 'Site',
    block: () => block,
    insert: vi.fn(async () => !options.gone),
    send: vi.fn(async () => true)
  } satisfies KinVoiceChat
  const deps = {
    prepare: vi.fn(async (): Promise<KinVoiceChat | string> => chat),
    startDictation: vi.fn((_chat: KinVoiceChat, words: (text: string) => boolean) => {
      onWords = words
    }),
    stopDictation: vi.fn(),
    cancelDictation: vi.fn(),
    autoSend: () => options.autoSend ?? true,
    fixNames: (text: string) => text.replace('Bavonti', 'Bhavonti'),
    copy: vi.fn(async () => undefined),
    publish: (state: KinVoiceState) => void shown.push(state)
  }
  const session = new KinVoiceSession(deps)
  return {
    session,
    chat,
    deps,
    shown,
    phases: () => shown.map((s) => s.phase),
    setBlock: (next: KinVoiceBlock | null) => {
      block = next
    },
    say: (text: string) => onWords(text),
    /** Key, words, key: up to the moment the engine is done. */
    speak: async (...parts: string[]) => {
      session.key()
      await vi.advanceTimersByTimeAsync(0)
      session.onDictation('starting')
      session.onDictation('listening')
      parts.forEach((part) => onWords(part))
      session.key()
      session.onDictation('stopping')
      session.onDictation('idle')
      await vi.advanceTimersByTimeAsync(60)
    }
  }
}

describe('KinVoiceSession', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('sends the words once the countdown ends', async () => {
    const t = setup()
    await t.speak('Make the logo', 'bigger')
    expect(t.deps.stopDictation).toHaveBeenCalledOnce()
    expect(t.shown.at(-1)).toEqual({
      phase: 'countdown',
      chat: 'Site',
      text: 'Make the logo bigger',
      ms: COUNTDOWN_MS
    })
    expect(t.chat.insert).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(COUNTDOWN_MS)
    expect(t.chat.insert).toHaveBeenCalledExactlyOnceWith('Make the logo bigger')
    expect(t.chat.send).toHaveBeenCalledOnce()
    expect(t.phases().at(-1)).toBe('sent')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(t.phases().at(-1)).toBe('idle')
  })

  it('shows and sends the names spelled right', async () => {
    const t = setup()
    await t.speak('Call Bavonti')
    expect(t.shown.at(-1)?.text).toBe('Call Bhavonti')
    await vi.advanceTimersByTimeAsync(COUNTDOWN_MS)
    expect(t.chat.insert).toHaveBeenCalledExactlyOnceWith('Call Bhavonti')
  })

  it('Esc in the countdown sends nothing', async () => {
    const t = setup()
    await t.speak('Delete it')
    t.session.cancel()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(t.chat.insert).not.toHaveBeenCalled()
    expect(t.chat.send).not.toHaveBeenCalled()
    expect(t.phases()).toContain('cancelled')
  })

  it('Esc while listening cancels the dictation', async () => {
    const t = setup()
    t.session.key()
    await vi.advanceTimersByTimeAsync(0)
    t.session.onDictation('listening')
    t.session.cancel()
    t.session.onDictation('idle')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(t.deps.cancelDictation).toHaveBeenCalledOnce()
    expect(t.chat.insert).not.toHaveBeenCalled()
  })

  it('the key in the countdown sends now, once', async () => {
    const t = setup()
    await t.speak('Ship it')
    t.session.key()
    await vi.advanceTimersByTimeAsync(COUNTDOWN_MS * 2)
    expect(t.chat.send).toHaveBeenCalledOnce()
  })

  it.each(['Go.', 'approved', 'OK-2J9D'])('never sends %j by itself', async (words) => {
    const t = setup()
    await t.speak(words)
    await vi.advanceTimersByTimeAsync(20_000)
    expect(t.chat.insert).toHaveBeenCalledExactlyOnceWith(words)
    expect(t.chat.send).not.toHaveBeenCalled()
    expect(t.phases()).toContain('held')
  })

  it.each(['draft', 'shell'] as const)('holds when the chat has a %s', async (block) => {
    const t = setup({ block })
    await t.speak('Make it blue')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(t.chat.insert).toHaveBeenCalledOnce()
    expect(t.chat.send).not.toHaveBeenCalled()
  })

  it('a question that comes up meanwhile gets no keys: the words are copied', async () => {
    const t = setup()
    await t.speak('Make it blue')
    t.setBlock('question')
    await vi.advanceTimersByTimeAsync(COUNTDOWN_MS)
    expect(t.chat.insert).not.toHaveBeenCalled()
    expect(t.deps.copy).toHaveBeenCalledExactlyOnceWith('Make it blue')
    expect(t.phases()).toContain('error')
  })

  it('a closed chat: the words are copied', async () => {
    const t = setup({ gone: true })
    await t.speak('Make it blue')
    await vi.advanceTimersByTimeAsync(COUNTDOWN_MS)
    expect(t.chat.send).not.toHaveBeenCalled()
    expect(t.deps.copy).toHaveBeenCalledOnce()
  })

  it('does not send with auto-send off', async () => {
    const t = setup({ autoSend: false })
    await t.speak('Make it blue')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(t.chat.insert).toHaveBeenCalledOnce()
    expect(t.chat.send).not.toHaveBeenCalled()
  })

  it('says so when it can not start or heard nothing', async () => {
    const t = setup()
    t.deps.prepare.mockResolvedValueOnce('Open a chat in Kin first')
    t.session.key()
    await vi.advanceTimersByTimeAsync(0)
    expect(t.shown.at(-1)).toMatchObject({ phase: 'error', text: 'Open a chat in Kin first' })
    expect(t.deps.startDictation).not.toHaveBeenCalled()
    await t.speak()
    expect(t.phases().at(-1)).toBe('error')
    expect(t.chat.insert).not.toHaveBeenCalled()
  })

  it('a retry after an engine error leaves a draft and never sends', async () => {
    const t = setup()
    t.session.key()
    await vi.advanceTimersByTimeAsync(0)
    t.session.onDictation('listening')
    t.session.onDictation('error')
    t.say('Late words')
    await vi.advanceTimersByTimeAsync(20_000)
    expect(t.chat.insert).toHaveBeenCalledExactlyOnceWith('Late words')
    expect(t.chat.send).not.toHaveBeenCalled()
  })
})
