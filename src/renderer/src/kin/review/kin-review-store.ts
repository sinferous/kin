// Kin review tray: the list, the design on the screen, and what goes back to the chat.
// The buttons and the voice commands use the same actions.
import { create } from 'zustand'
import { useAppStore } from '@/store'
import {
  isKinReviewGoodText,
  kinReviewFixText,
  kinReviewGoodText,
  kinReviewItems,
  type KinReviewCheck
} from '../../../../shared/kin/kin-review'
import { findKinChatOfSession } from '../inbox/kin-chat-place'
import { KIN_SEND_NOTES, sendToKinChat } from '../inbox/kin-chat-send'

const DONE_KEY = 'kin.review.done'
const MAX_DONE = 400

function readDone(): ReadonlySet<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]') as unknown
    return new Set(Array.isArray(raw) ? raw.filter((id) => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

type KinReviewState = {
  checks: KinReviewCheck[]
  items: KinReviewCheck[]
  done: ReadonlySet<string>
  currentId: string | null
  /** The file on the screen, when one check has more files. */
  file: string | null
  /** Corrections that are not sent yet, by check and file. */
  corrections: Readonly<Record<string, Readonly<Record<string, string>>>>
  sending: boolean
  note: string
  refresh: () => void
  showFile: (file: string) => void
  /** Writes the correction of one file; the file on the screen when none is given. */
  correct: (text: string, file?: string) => void
  next: () => void
  putAway: () => void
  approve: () => Promise<void>
  fix: () => Promise<void>
}

/**
 * Chats that work now: a design with problems is not ready yet there. An answer to "this design is
 * good" is no work on the other designs, so those stay in the tray.
 */
function workingSessions(): Set<string> {
  const sessions = new Set<string>()
  for (const entry of useAppStore.getState().agentStatusByPaneKey.values()) {
    if (entry.state === 'working' && entry.providerSession && !isKinReviewGoodText(entry.prompt)) {
      sessions.add(entry.providerSession.id)
    }
  }
  return sessions
}

export function currentKinReview(state: KinReviewState): KinReviewCheck | null {
  return state.items.find((item) => item.id === state.currentId) ?? state.items[0] ?? null
}

export function currentKinReviewFile(state: KinReviewState): string | null {
  const item = currentKinReview(state)
  return item ? (item.files.find((file) => file === state.file) ?? item.files[0]) : null
}

export function hasKinCorrection(state: KinReviewState, id: string): boolean {
  return Object.values(state.corrections[id] ?? {}).some((text) => text.trim())
}

export const useKinReviewStore = create<KinReviewState>((set, get) => {
  const move = (item: KinReviewCheck | null | undefined, note = ''): void =>
    set({ currentId: item?.id ?? null, file: null, note })

  /** The design that was after this one comes on the screen. */
  const finish = (id: string): void => {
    const { items, done, corrections } = get()
    const at = items.findIndex((item) => item.id === id)
    const rest = items.filter((item) => item.id !== id)
    const nextDone = [...done, id].slice(-MAX_DONE)
    localStorage.setItem(DONE_KEY, JSON.stringify(nextDone))
    const { [id]: _sent, ...others } = corrections
    void _sent
    set({ done: new Set(nextDone), items: rest, corrections: others })
    if (currentKinReview(get())?.id !== get().currentId) {
      move(rest[at] ?? rest[0])
    }
  }

  const send = async (item: KinReviewCheck, text: string): Promise<boolean> => {
    if (get().sending) {
      return false
    }
    const chat = findKinChatOfSession(useAppStore.getState(), item.session)
    if (!chat) {
      set({ note: KIN_SEND_NOTES.gone })
      return false
    }
    set({ sending: true, note: '' })
    const result = await sendToKinChat(chat, text)
    set({ sending: false, note: result === 'sent' ? '' : KIN_SEND_NOTES[result] })
    return result === 'sent'
  }

  return {
    checks: [],
    items: [],
    done: readDone(),
    currentId: null,
    file: null,
    corrections: {},
    sending: false,
    note: '',
    refresh: () => {
      const { checks, done, items: before } = get()
      const items = kinReviewItems(checks, done, workingSessions(), Date.now())
      if (items.map((i) => i.id).join('\n') === before.map((i) => i.id).join('\n')) {
        return
      }
      set({ items })
      const { currentId } = get()
      if (!items.some((item) => item.id === currentId)) {
        move(items[0])
      }
    },
    showFile: (file) => set({ file }),
    correct: (text, file = currentKinReviewFile(get()) ?? undefined) => {
      const item = currentKinReview(get())
      if (item && file) {
        const { corrections } = get()
        set({
          corrections: { ...corrections, [item.id]: { ...corrections[item.id], [file]: text } }
        })
      }
    },
    next: () => {
      const { items } = get()
      const at = items.findIndex((item) => item.id === currentKinReview(get())?.id)
      move(items[(at + 1) % items.length])
    },
    putAway: () => {
      const item = currentKinReview(get())
      if (item) {
        finish(item.id)
      }
    },
    approve: async () => {
      const item = currentKinReview(get())
      if (item && hasKinCorrection(get(), item.id)) {
        set({ note: 'You wrote a correction. Click Fix to send it, or clear the text first.' })
      } else if (item && (await send(item, kinReviewGoodText(item.files)))) {
        finish(item.id)
      }
    },
    fix: async () => {
      const item = currentKinReview(get())
      const text = item ? kinReviewFixText(item.files, get().corrections[item.id] ?? {}) : ''
      if (!text) {
        set({ note: 'Write what should change first.' })
      } else if (item && (await send(item, text))) {
        finish(item.id)
      }
    }
  }
})
