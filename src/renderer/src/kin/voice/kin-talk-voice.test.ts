import { beforeEach, describe, expect, it, vi } from 'vitest'
import { hushKinVoice, louderKinSound, sayWithKinVoice } from './kin-talk-voice'

const piperSay = vi.fn()
const spoken: string[] = []
const started: FakeSource[] = []

class FakeSource {
  onended: (() => void) | null = null
  buffer: unknown = null
  connect(): void {}
  start(): void {
    started.push(this)
  }
  stop(): void {
    this.onended?.()
  }
}
class FakeContext {
  destination = {}
  resume = async (): Promise<void> => {}
  suspend = async (): Promise<void> => {}
  createBuffer = () => ({ copyToChannel: () => {} })
  createBufferSource = () => new FakeSource()
}

beforeEach(() => {
  piperSay.mockReset()
  spoken.length = 0
  started.length = 0
  vi.stubGlobal('window', { api: { kin: { voice: { piperSay } } } })
  vi.stubGlobal('AudioContext', FakeContext)
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      onend: (() => void) | null = null
      constructor(readonly text: string) {}
    }
  )
  vi.stubGlobal('speechSynthesis', {
    getVoices: () => [{ name: 'David', lang: 'en-US', localService: true }],
    speak: (utterance: { text: string; onend: () => void }) => {
      spoken.push(utterance.text)
      utterance.onend()
    },
    cancel: () => {}
  })
})

const sound = { samples: new Float32Array(10), rate: 22050 }

describe('louderKinSound', () => {
  it('makes a quiet sentence louder and never lets a loud one distort', () => {
    expect(louderKinSound(new Float32Array([0.1, -0.2]))[1]).toBeCloseTo(-0.44)
    expect(louderKinSound(new Float32Array([0.1, -0.8]))[1]).toBeCloseTo(-0.95)
    expect(louderKinSound(new Float32Array([0, 0]))[0]).toBe(0)
  })
})

describe('sayWithKinVoice', () => {
  it('plays the Piper sound and ends with it', async () => {
    piperSay.mockResolvedValue(sound)
    const said = sayWithKinVoice('Hello.', 'Piper')
    await vi.waitFor(() => expect(started).toHaveLength(1))
    started[0]!.onended?.()
    await said
    expect(spoken).toEqual([])
  })

  it.each([
    ['is not there', () => piperSay.mockResolvedValue(null)],
    ['fails', () => piperSay.mockRejectedValue(new Error('gone'))]
  ])('uses a Windows voice when Piper %s', async (_name, prepare) => {
    prepare()
    await sayWithKinVoice('Hello.', 'Piper')
    expect(spoken).toEqual(['Hello.'])
  })

  it('does not ask Piper for a Windows voice', async () => {
    await sayWithKinVoice('Hello.', 'David')
    expect(piperSay).not.toHaveBeenCalled()
    expect(spoken).toEqual(['Hello.'])
  })

  it('stops while it speaks', async () => {
    piperSay.mockResolvedValue(sound)
    const said = sayWithKinVoice('Hello.', 'Piper')
    await vi.waitFor(() => expect(started).toHaveLength(1))
    hushKinVoice()
    await said
  })

  it('says nothing when it is stopped before the sound is ready', async () => {
    let ready: (value: typeof sound) => void = () => {}
    piperSay.mockReturnValue(new Promise((resolve) => (ready = resolve)))
    const said = sayWithKinVoice('Hello.', 'Piper')
    hushKinVoice()
    ready(sound)
    await said
    expect(started).toHaveLength(0)
    expect(spoken).toEqual([])
  })
})
