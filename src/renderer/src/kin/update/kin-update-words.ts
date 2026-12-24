// Kin update: what the panel and Settings say.
import type { AppState } from '@/store/types'
import type { KinBuildChange, KinUpdateState } from '../../../../shared/kin/kin-update-types'
import { kinChatNameOf } from '../inbox/use-kin-inbox'
import { formatClock, formatDay } from '../reminders/kin-reminder-time'

const MOST_CHANGES = 8

/** Inside a sentence: "today, 3:12 PM", but "Dec 12, 3:12 PM". */
export function kinBuildTime(at: number, now: number): string {
  const day = formatDay(at, now).replace(/^(?:Today|Yesterday|Tomorrow)$/, (word) =>
    word.toLowerCase()
  )
  return `${day}, ${formatClock(at)}`
}

export type KinChangeGroup = { title: string; texts: string[] }

/** The newest eight changes: new things first, then repairs. */
export function kinChangeGroups(changes: readonly KinBuildChange[]): {
  groups: KinChangeGroup[]
  more: number
} {
  const shown = changes.slice(0, MOST_CHANGES)
  const texts = (kind: KinBuildChange['kind']): string[] =>
    shown.filter((change) => change.kind === kind).map((change) => change.text)
  const groups = [
    { title: 'New', texts: texts('new') },
    { title: 'Repaired', texts: texts('fix') }
  ]
  return {
    groups: groups.filter((group) => group.texts.length > 0),
    more: changes.length - shown.length
  }
}

/** The chats that work now. A helper belongs to its own chat, so it is not in the list. */
export function workingKinChats(state: AppState): string[] {
  return [...state.agentStatusByPaneKey].flatMap(([key, entry]) =>
    entry.state === 'working' && !entry.orchestration?.parentPaneKey && !entry.restoredUnconfirmed
      ? [kinChatNameOf(state, key) ?? 'A chat']
      : []
  )
}

export function kinUpdateStatus(state: KinUpdateState): string {
  if (state.error) {
    return state.error
  }
  if (state.step === 'checking') {
    return `Checking the file… ${state.percent}%`
  }
  if (state.step === 'ready') {
    return 'Kin closes now and opens again.'
  }
  return state.next
    ? 'Kin closes, installs the update and opens again. Your tabs come back.'
    : 'A new build may run now. Kin shows it when it is ready.'
}

export function kinFolderNote(state: KinUpdateState): string {
  if (!state.folder) {
    return 'Off. Kin does not look for new builds.'
  }
  switch (state.found) {
    case 'newer':
      return 'A new build is ready.'
    case 'same':
      return 'You have the newest build.'
    case 'no-installer':
      return 'There is no installer in this folder now.'
    case 'no-folder':
      return 'Kin cannot find this folder now.'
    case 'unknown':
      return 'Kin looks here every minute.'
  }
}
