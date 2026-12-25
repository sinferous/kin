// Kin talk: connects the talker to the chats, the calendar, the recording and the player.
import { useEffect } from 'react'
import { create } from 'zustand'
import { useAppStore } from '@/store'
import { isDictationUnderway } from '@/components/dictation/dictation-session-machine'
import { KinTalkLines } from '../../../../shared/kin/kin-talk-lines'
import { isKinVoiceBusy, KIN_VOICE_IDLE } from '../../../../shared/kin/kin-voice-types'
import { kinMeetingNow } from '../calendar/use-kin-calendar'
import { quietKinPlayer } from '../player/kin-player'
import { kinTalkChats, lastKinAnswer } from './kin-talk-chats'
import { KinTalker } from './kin-talker'
import { hushKinVoice, restKinVoice, sayWithKinVoice } from './kin-talk-voice'
import { changeKinVoiceSettings, useKinVoiceStatus } from './kin-voice-status'
import { useKinVoicePhase } from './use-kin-voice'

const NOTE_MS = 2500

export const useKinTalkState = create<{ reading: boolean }>(() => ({ reading: false }))

let talker: KinTalker | null = null

/** The top bar button and the system-wide key. */
export function readLastKinAnswer(): void {
  talker?.read()
  useKinTalkState.setState({ reading: talker?.reading ?? false })
}

export function toggleKinMute(): void {
  const muted = useKinVoiceStatus.getState().status?.settings.muted ?? false
  void changeKinVoiceSettings({ muted: !muted })
}

const voiceBusy = (): boolean => isKinVoiceBusy(useKinVoicePhase.getState().phase)

/** Once per window (the top bar). */
export function useKinTalk(): void {
  useEffect(() => {
    const api = window.api?.kin?.voice
    if (!api) {
      return
    }
    let noteTimer: ReturnType<typeof setTimeout> | null = null
    const own = new KinTalker({
      quiet: () => {
        const status = useKinVoiceStatus.getState().status
        // Not loaded yet counts as muted: Kin must not speak before it knows.
        if (!status || status.settings.muted) {
          return 'muted'
        }
        if (kinMeetingNow(Date.now())) {
          return 'meeting'
        }
        return voiceBusy() || isDictationUnderway(useAppStore.getState().dictationState)
          ? 'recording'
          : null
      },
      say: (sentence) =>
        sayWithKinVoice(sentence, useKinVoiceStatus.getState().status?.settings.voice ?? ''),
      hush: hushKinVoice,
      lastAnswer: lastKinAnswer,
      lines: new KinTalkLines(() => useKinVoiceStatus.getState().status?.settings.callMe ?? ''),
      onTalking: (on) => {
        api.talking(on)
        quietKinPlayer(on)
        if (!on) {
          restKinVoice()
          useKinTalkState.setState({ reading: false })
        }
      },
      note: (text) => {
        api.publish({ phase: 'error', chat: '', text })
        if (noteTimer) {
          clearTimeout(noteTimer)
        }
        noteTimer = setTimeout(() => {
          if (!voiceBusy()) {
            api.publish(KIN_VOICE_IDLE)
          }
        }, NOTE_MS)
      }
    })
    talker = own
    own.onChats(kinTalkChats(useAppStore.getState()))
    const cleanups = [
      api.onAction((action) => {
        if (action === 'read') {
          readLastKinAnswer()
        }
      }),
      useAppStore.subscribe((state, before) => {
        if (state.agentStatusByPaneKey !== before.agentStatusByPaneKey) {
          own.onChats(kinTalkChats(state))
        }
        if (state.dictationState !== before.dictationState) {
          own.onQuiet()
        }
      }),
      useKinVoicePhase.subscribe(() => own.onQuiet()),
      useKinVoiceStatus.subscribe((state, before) => {
        if (state.status?.settings.muted !== before.status?.settings.muted) {
          own.onQuiet()
        }
      })
    ]
    return () => {
      cleanups.forEach((cleanup) => cleanup())
      own.stop()
      if (noteTimer) {
        clearTimeout(noteTimer)
      }
      talker = null
    }
  }, [])
}
