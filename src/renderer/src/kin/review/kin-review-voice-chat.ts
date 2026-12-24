// Kin review tray by voice: takes the place of the chat for the talk key while the tray is on the
// screen. It uses the same actions as the buttons.
import { useAppStore } from '@/store'
import { kinFileName } from '../../../../shared/kin/kin-review'
import { kinReviewCommand, type KinReviewCommand } from '../../../../shared/kin/kin-review-voice'
import { isHeldVoiceText } from '../../../../shared/kin/kin-voice-hold'
import { findKinChatOfSession } from '../inbox/kin-chat-place'
import { useKinInboxStore } from '../inbox/kin-inbox-store'
import { kinChatNameOf } from '../inbox/use-kin-inbox'
import { findKinVoiceChat, type KinVoiceChatWithTarget } from '../voice/kin-voice-chat'
import type { KinVoiceOrder } from '../voice/kin-voice-session'
import {
  currentKinReview,
  currentKinReviewFile,
  hasKinCorrection,
  useKinReviewStore
} from './kin-review-store'

/** The recording pill floats above this, over the field where the words land. */
const ANCHOR = '.kin-review-side .kin-inbox-actions'

function isTrayOnScreen(): boolean {
  const { open, tab } = useKinInboxStore.getState()
  return open && tab === 'review' && document.visibilityState === 'visible'
}

const no = (why: string, keep = false): KinVoiceOrder => ({ kind: 'no', why, keep })

/** The tray is open but empty: a late "approve" must not answer something else in a chat. */
function findChatWithoutCommands(): KinVoiceChatWithTarget | null {
  const chat = findKinVoiceChat()
  return (
    chat && {
      ...chat,
      read: (words) => (kinReviewCommand(words) ? no('There is nothing to review now', true) : null)
    }
  )
}

/** Null when the tray is closed or hidden: then the words go to the chat. */
export function findKinReviewVoice(): KinVoiceChatWithTarget | null {
  const review = useKinReviewStore.getState
  const item = currentKinReview(review())
  const file = currentKinReviewFile(review())
  const root = document.querySelector<HTMLElement>(ANCHOR)
  if (!isTrayOnScreen()) {
    return null
  }
  if (!item || !file || !root) {
    return findChatWithoutCommands()
  }
  const chat = (): string | null => findKinChatOfSession(useAppStore.getState(), item.session)
  const paneKey = chat()
  const many = item.files.length > 1
  let command: KinReviewCommand | null = null

  const read = (words: string): KinVoiceOrder => {
    command = kinReviewCommand(words)
    if (!command) {
      return no('Say "approve", "next", or "fix" and the change', true)
    }
    if (command.kind === 'next') {
      return review().items.length > 1 ? { kind: 'now' } : no('This is the only design')
    }
    const text = command.kind === 'fix' ? command.text : ''
    if (!chat()) {
      return no('The chat is closed', text !== '')
    }
    const written = hasKinCorrection(review(), item.id)
    if (command.kind === 'approve') {
      return written
        ? no('You wrote a correction. Say "fix" to send it')
        : {
            kind: 'send',
            text: `Approve ${many ? `${item.files.length} designs` : kinFileName(file)}`,
            hold: false
          }
    }
    if (!text) {
      return written
        ? { kind: 'send', text: 'Send your correction', hold: false }
        : no('Say "fix" and what should change')
    }
    return { kind: 'send', text: `${kinFileName(file)}: ${text}`, hold: isHeldVoiceText(text) }
  }

  return {
    target: { kind: 'composer', root, insert: () => true },
    name: (paneKey && kinChatNameOf(useAppStore.getState(), paneKey)) || 'Review',
    block: () => null,
    read,
    notes: {
      gone: 'Another design is on the screen now',
      held: () =>
        review().note ||
        (command?.kind === 'approve'
          ? 'Not sent yet. Click Approve'
          : 'In the tray. Click Fix to send')
    },
    insert: async () => {
      if (!isTrayOnScreen() || currentKinReview(review())?.id !== item.id) {
        return false
      }
      useKinReviewStore.setState({ note: '' })
      if (command?.kind === 'fix' && command.text) {
        const before = review().corrections[item.id]?.[file]?.trimEnd()
        review().correct(before ? `${before}\n${command.text}` : command.text, file)
      }
      return true
    },
    send: async () => {
      if (command?.kind === 'next') {
        review().next()
        return true
      }
      await (command?.kind === 'approve' ? review().approve() : review().fix())
      return !review().items.some((i) => i.id === item.id)
    }
  }
}
