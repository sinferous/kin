// Kin talk: makes the sound of a sentence. Own process: a crash or a slow sentence in the engine
// does not touch Kin, and its memory is free again when Kin is silent.
import { createRequire } from 'node:module'
import type { KinPiperReply, KinPiperRequest } from '../../../shared/kin/kin-piper-types'

type Engine = {
  createOfflineTts: (config: unknown) => unknown
  offlineTtsGenerate: (
    voice: unknown,
    request: { text: string; sid: number; speed: number; enableExternalBuffer: boolean }
  ) => { samples: Float32Array<ArrayBuffer>; sampleRate: number }
}

let engine: Engine | null = null
let voice: unknown = null

function answer(request: KinPiperRequest): KinPiperReply | null {
  if (request.type === 'load') {
    engine = createRequire(request.engine)(request.engine) as Engine
    voice = engine.createOfflineTts({
      model: {
        vits: { model: request.model, tokens: request.tokens, dataDir: request.dataDir },
        numThreads: 4,
        provider: 'cpu',
        debug: 0
      },
      maxNumSentences: 1
    })
    return null
  }
  if (!engine || !voice) {
    return { id: request.id }
  }
  // Electron does not allow buffers that point into the engine's memory.
  const { samples, sampleRate } = engine.offlineTtsGenerate(voice, {
    text: request.text,
    sid: 0,
    speed: 1,
    enableExternalBuffer: false
  })
  return { id: request.id, ...(samples.length > 0 ? { sound: { samples, rate: sampleRate } } : {}) }
}

process.parentPort.on('message', (event: { data: KinPiperRequest }) => {
  const reply = answer(event.data)
  if (reply) {
    process.parentPort.postMessage(reply)
  }
})
