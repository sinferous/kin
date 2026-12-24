// Kin night queue by voice: "Tonight, <task>" goes to the list, in the workspace of the last chat.
// All other words go to the chat as before.
import { useAppStore } from '@/store'
import { kinNightVoiceTask } from '../../../../shared/kin/kin-night-voice-words'
import { isHeldVoiceText } from '../../../../shared/kin/kin-voice-hold'
import { kinWorkspaces, type KinDeskTab } from '../desk/use-kin-desk-workspaces'
import type { KinVoiceChatWithTarget } from '../voice/kin-voice-chat'
import type { KinVoiceOrder } from '../voice/kin-voice-session'
import { addKinNightTask, useKinNightStore } from './kin-night-store'

/** Kin's pill and the notch say "Sending to …" and "Sent to …" with this name. */
const LIST = "tonight's list"

const no = (why: string, keep = false): KinVoiceOrder => ({ kind: 'no', why, keep })

function placeFor(workspace: string | null): KinDeskTab | undefined {
  const state = useAppStore.getState()
  const all = kinWorkspaces(state)
  return (
    all.find((w) => w.matchKey === workspace) ??
    all.find((w) => w.matchKey === state.activeWorkspaceKey) ??
    all[0]
  )
}

/** No chat is open: only the list takes words. */
function listOnly(): KinVoiceChatWithTarget {
  return {
    // Not on the page: Kin's recording pill then floats at the bottom of the window.
    target: { kind: 'composer', root: document.createElement('div'), insert: () => true },
    name: LIST,
    block: () => null,
    insert: async () => false,
    send: async () => false
  }
}

/** The chat (or the review tray) for the talk key, with the list beside it. */
export function withKinNightVoice(
  chat: KinVoiceChatWithTarget | null
): KinVoiceChatWithTarget | null {
  const place = placeFor(chat?.workspace ?? null)
  if (!place) {
    return chat
  }
  const normal = chat ?? listOnly()
  const read = (words: string): KinVoiceOrder | null => {
    const task = kinNightVoiceTask(words)
    if (task === null) {
      return chat ? (chat.read?.(words) ?? null) : no('Open a chat in Kin first', true)
    }
    if (!task) {
      return no('Say "Tonight" and then the task')
    }
    if (isHeldVoiceText(task)) {
      // An approval belongs to the request on the screen, not to a new chat at night.
      return no('Kin takes no approvals by voice', true)
    }
    Object.assign(voice, {
      name: LIST,
      block: () => null,
      notes: { gone: 'The list is not ready yet', held: () => 'Not saved' },
      insert: async () => useKinNightStore.getState().ready,
      send: async () => addKinNightTask(task, place.key)
    } satisfies Partial<KinVoiceChatWithTarget>)
    return { kind: 'save', text: `${place.label}: ${task}` }
  }
  const voice: KinVoiceChatWithTarget = { ...normal, read }
  return voice
}
