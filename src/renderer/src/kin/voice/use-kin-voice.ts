// Kin voice: connects the system-wide key (main process) to the dictation engine and the last chat.
import { useEffect } from 'react'
import { create } from 'zustand'
import { useAppStore } from '@/store'
import { fixKinVoiceNames } from '../../../../shared/kin/kin-voice-names'
import type { KinVoicePhase } from '../../../../shared/kin/kin-voice-types'
import { createWordFilterLookup } from '../../../../shared/speech/dictation/dictation-word-filter'
import { dispatchDictationControl } from '@/components/dictation/dictation-control-events'
import { isDictationUnderway } from '@/components/dictation/dictation-session-machine'
import { checkSpeechModelUpdate } from '@/components/dictation/speech-model-update-check'
import { withKinNightVoice } from '../night/kin-night-voice'
import { findKinReviewVoice } from '../review/kin-review-voice-chat'
import { findKinVoiceChat, followLastKinChat, type KinVoiceChatWithTarget } from './kin-voice-chat'
import { KinVoiceSession } from './kin-voice-session'
import { loadKinVoiceStatus, useKinVoiceStatus } from './kin-voice-status'
import { setKinVoiceTarget } from './kin-voice-words-target'

/** What the voice does now; Kin does not speak while it listens. */
export const useKinVoicePhase = create<{ phase: KinVoicePhase }>(() => ({ phase: 'idle' }))

/** The English word list is big: loaded with the first name. */
let isCommonWord: ((word: string) => boolean) | null = null
async function loadCommonWords(): Promise<void> {
  const { COMMON_ENGLISH_WORDS } =
    await import('../../../../shared/speech/dictation/dictation-english-words')
  isCommonWord ??= createWordFilterLookup(COMMON_ENGLISH_WORDS)
}

async function prepare(): Promise<KinVoiceChatWithTarget | string> {
  const voice = useAppStore.getState().settings?.voice
  if (!voice?.enabled || !voice.sttModel) {
    return 'Turn on voice in Kin settings first'
  }
  // While the review tray is on the screen, the words are commands for it. "Tonight, …" is always
  // a task for the night.
  const chat = withKinNightVoice(findKinReviewVoice() ?? findKinVoiceChat())
  if (!chat) {
    return 'Open a chat in Kin first'
  }
  if (chat.block() === 'question') {
    return 'This chat has a question for you'
  }
  return (await checkSpeechModelUpdate(voice)) ? 'Kin needs its voice model. See settings' : chat
}

/** Once per window (the top bar). */
export function useKinVoice(): void {
  useEffect(() => {
    const api = window.api?.kin?.voice
    if (!api) {
      return
    }
    const names = (): string[] => useKinVoiceStatus.getState().status?.names ?? []
    const readSettings = (): void =>
      void loadKinVoiceStatus().then(() => {
        if (names().length > 0) {
          void loadCommonWords()
        }
      })
    readSettings()
    const session = new KinVoiceSession({
      prepare,
      startDictation: (chat, onWords) => {
        const { target } = chat as KinVoiceChatWithTarget
        const root = target.kind === 'composer' ? target.root : target.pane
        setKinVoiceTarget({ kind: 'composer', root, insert: onWords })
        dispatchDictationControl('start')
      },
      stopDictation: () => dispatchDictationControl('stop'),
      cancelDictation: () => {
        // A start that was dropped must not give its target to the next dictation.
        setKinVoiceTarget(null)
        dispatchDictationControl('cancel')
      },
      autoSend: () => useKinVoiceStatus.getState().status?.settings.autoSend ?? true,
      fixNames: (text) => (isCommonWord ? fixKinVoiceNames(text, names(), isCommonWord) : text),
      copy: (text) => window.api.ui.writeClipboardText(text),
      publish: (state) => {
        useKinVoicePhase.setState({ phase: state.phase })
        api.publish(state)
      }
    })
    const cleanups = [
      followLastKinChat(),
      api.onAction((action) => {
        if (action === 'cancel') {
          session.cancel()
        } else if (action === 'read') {
          // For use-kin-talk.ts.
        } else if (!session.active && isDictationUnderway(useAppStore.getState().dictationState)) {
          // Ctrl+E is recording: the key stops that one.
          dispatchDictationControl('stop')
        } else {
          readSettings()
          session.key()
        }
      }),
      useAppStore.subscribe((state, before) => {
        if (state.dictationState !== before.dictationState) {
          session.onDictation(state.dictationState)
        }
        if (state.liveText !== before.liveText) {
          session.onLiveText(
            [state.liveText.committed, state.liveText.tentative].filter(Boolean).join(' ').trim()
          )
        }
      })
    ]
    return () => {
      session.cancel()
      cleanups.forEach((cleanup) => cleanup())
    }
  }, [])
}
