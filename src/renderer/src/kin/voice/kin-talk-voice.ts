// Kin talk: the voice. Piper or the system makes the sound on this computer; no text leaves it.
import { KIN_PIPER_VOICE, type KinPiperSound } from '../../../../shared/kin/kin-piper-types'

/** Voices that this PC has itself. An online voice would send the words away. */
export function kinTalkVoices(): SpeechSynthesisVoice[] {
  return speechSynthesis.getVoices().filter((voice) => voice.localService)
}

function pickVoice(name: string): SpeechSynthesisVoice | null {
  const voices = kinTalkVoices()
  return (
    voices.find((voice) => voice.name === name) ??
    voices.find((voice) => voice.lang.startsWith('en')) ??
    voices[0] ??
    null
  )
}

/** Held while it speaks: Chromium can drop an utterance that nothing refers to, with its events. */
let current: SpeechSynthesisUtterance | null = null
let sound: AudioContext | null = null
let playing: AudioBufferSourceNode | null = null
/** Goes up with each hush, so a sentence that is still being made is not played after it. */
let hushes = 0

function sayWithSystem(sentence: string, voiceName: string): Promise<void> {
  const voice = pickVoice(voiceName)
  if (!voice) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(sentence)
    current = utterance
    utterance.voice = voice
    utterance.lang = voice.lang
    utterance.onend = utterance.onerror = () => {
      if (current === utterance) {
        current = null
      }
      resolve()
    }
    speechSynthesis.speak(utterance)
  })
}

/** Piper is 7 dB quieter than the Windows voices. */
const PIPER_GAIN = 2.2
const MAX_PEAK = 0.95

/** Louder, but never so loud that it distorts. */
export function louderKinSound(samples: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const peak = samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0)
  const gain = Math.min(PIPER_GAIN, peak > 0 ? MAX_PEAK / peak : 1)
  return samples.map((sample) => sample * gain)
}

async function play({ samples, rate }: KinPiperSound): Promise<void> {
  const context = (sound ??= new AudioContext())
  const before = hushes
  await context.resume()
  if (before !== hushes) {
    return
  }
  const buffer = context.createBuffer(1, samples.length, rate)
  buffer.copyToChannel(louderKinSound(samples), 0)
  const source = context.createBufferSource()
  source.buffer = buffer
  source.connect(context.destination)
  playing = source
  await new Promise<void>((resolve) => {
    source.onended = () => resolve()
    source.start()
  })
  if (playing === source) {
    playing = null
  }
}

/** Ends when the sentence is said, stopped, or could not be said. */
export async function sayWithKinVoice(sentence: string, voiceName: string): Promise<void> {
  if (voiceName === KIN_PIPER_VOICE) {
    const before = hushes
    const made = await window.api.kin.voice.piperSay(sentence).catch(() => null)
    if (before !== hushes) {
      return
    }
    if (made) {
      return play(made)
    }
  }
  return sayWithSystem(sentence, voiceName)
}

export function hushKinVoice(): void {
  hushes += 1
  playing?.stop()
  playing = null
  speechSynthesis.cancel()
}

/** An open sound output keeps the PC's audio awake; let it rest when Kin is done. */
export function restKinVoice(): void {
  if (!playing) {
    void sound?.suspend()
  }
}
