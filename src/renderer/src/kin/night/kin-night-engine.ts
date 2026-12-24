// Kin night queue: follows the open chat, and starts the next task when the rules allow it.
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { chatPaneKeySessionId } from '../../../../shared/agent-session/view/chat-pane-address'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import {
  runningKinNightTask,
  type KinNightLimit,
  type KinNightTask
} from '../../../../shared/kin/kin-night-queue'
import {
  beginKinNight,
  kinNightChatOf,
  settleKinNight,
  type KinNightChat,
  type KinNightHold
} from '../../../../shared/kin/kin-night-rules'
import { findKinChatOfSession } from '../inbox/kin-chat-place'
import { kinChatAsks } from '../inbox/use-kin-inbox'
import { kinNightAgent, launchKinNightTask } from './kin-night-launch'
import { changeKinNight, patchKinNightTask, useKinNightStore } from './kin-night-store'

/** A usage number older than this is read again before a task starts. */
const LIMIT_FRESH_MS = 5 * 60_000

/** The chat's key in Kin; null when the chat is not there (any more). */
export function findKinNightChat(
  state: Pick<AppState, 'agentStatusByPaneKey'>,
  task: Pick<KinNightTask, 'place' | 'session'>
): string | null {
  for (const key of task.place ? state.agentStatusByPaneKey.keys() : []) {
    if ((chatPaneKeySessionId(key) ?? parsePaneKey(key)?.tabId) === task.place) {
      return key
    }
  }
  return task.session ? findKinChatOfSession(state as AppState, task.session) : null
}

function chatOf(task: KinNightTask): KinNightChat | null {
  const state = useAppStore.getState()
  const key = findKinNightChat(state, task)
  const row = key ? state.agentStatusByPaneKey.get(key) : undefined
  if (!key || !row) {
    return null
  }
  const asks = kinChatAsks(key)
  const chat = kinNightChatOf(row, asks ?? null)
  // Kin still reads the last message. Until then nobody knows if it asks something.
  return asks === undefined ? { ...chat, since: Date.now() } : chat
}

/** Since when the running task's chat is not there. */
let missing: { id: string; since: number } | null = null

function missingMs(now: number): number {
  const task = runningKinNightTask(useKinNightStore.getState().night)
  if (!task || findKinNightChat(useAppStore.getState(), task)) {
    missing = null
    return 0
  }
  if (missing?.id !== task.id) {
    missing = { id: task.id, since: now }
  }
  return now - missing.since
}

async function readLimit(): Promise<KinNightLimit | null> {
  const agent = kinNightAgent(useAppStore.getState())
  if (agent !== 'claude' && agent !== 'codex') {
    return null
  }
  const { rateLimits, refreshProviderUsage } = useAppStore.getState()
  if (Date.now() - (rateLimits[agent]?.updatedAt ?? 0) > LIMIT_FRESH_MS) {
    await refreshProviderUsage(agent).catch(() => undefined)
  }
  const session = useAppStore.getState().rateLimits[agent]?.session
  return session ? { usedPercent: session.usedPercent, resetsAt: session.resetsAt ?? null } : null
}

function showHold(hold: KinNightHold): void {
  if (JSON.stringify(hold) !== JSON.stringify(useKinNightStore.getState().hold)) {
    useKinNightStore.setState({ hold })
  }
}

async function beginNext(): Promise<void> {
  const { night } = useKinNightStore.getState()
  if (!night.run || runningKinNightTask(night)) {
    showHold(null)
    return
  }
  const [ram, limit] = await Promise.all([window.api.kin.night.ram(), readLimit()])
  let start: KinNightTask | null = null
  changeKinNight((now) => {
    const begun = beginKinNight(now, { now: Date.now(), ram, limit })
    start = begun.start
    showHold(begun.hold)
    return begun.night
  })
  if (start) {
    // Not awaited: a start that hangs must not stop the rules, which give it three minutes.
    void openChat(start)
  }
}

async function openChat(task: KinNightTask): Promise<void> {
  const opened = await launchKinNightTask(task).catch((error: unknown) => {
    console.warn('[kin-night] could not start a chat:', error)
    return { why: 'The chat did not start' }
  })
  const now = useKinNightStore.getState().night.tasks.find((t) => t.id === task.id)
  // The user can put the task back in the queue meanwhile.
  if (now?.startedAt === task.startedAt) {
    patchKinNightTask(
      task.id,
      'place' in opened ? opened : { state: 'failed', why: opened.why, endedAt: Date.now() }
    )
  }
}

let busy = false

/** Safe to call at any time and often. */
export async function tickKinNight(): Promise<void> {
  if (busy || !useKinNightStore.getState().ready) {
    return
  }
  busy = true
  try {
    const now = Date.now()
    const gone = missingMs(now)
    changeKinNight((night) => settleKinNight(night, { now, chatOf, missing: gone }))
    await beginNext()
  } catch (error) {
    console.warn('[kin-night] the queue could not go on:', error)
  } finally {
    busy = false
  }
}
