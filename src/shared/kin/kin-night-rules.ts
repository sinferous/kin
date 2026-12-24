// Kin night queue: how a task ends, and when the next one starts.
import type { AgentStatusEntry } from '../agent-status/contracts/agent-status-types'
import {
  runningKinNightTask,
  type KinNight,
  type KinNightLimit,
  type KinNightRam,
  type KinNightTask
} from './kin-night-queue'

/** Why the next task does not start yet. */
export type KinNightHold =
  | ({ kind: 'ram' } & KinNightRam)
  | ({ kind: 'limit' } & KinNightLimit)
  | null

export type KinNightChat = {
  is: 'new' | 'working' | 'background' | 'asks' | 'stopped' | 'failed' | 'done'
  since: number
  /** The last sign of life. */
  seen: number
  session?: string
  /** What it asks, or why it failed. */
  line?: string
}

export const KIN_NIGHT_LIMIT_PERCENT = 90

const MINUTE = 60_000
const START_MS = 3 * MINUTE
const GONE_MS = MINUTE
const ASKS_MS = MINUTE
/** A hook can wake a chat again just after its turn. */
const DONE_MS = 20_000
const BACKGROUND_MS = 30 * MINUTE
const SILENT_MS = 60 * MINUTE
const MAX_ENDED = 50

type StatusRow = Pick<
  AgentStatusEntry,
  | 'state'
  | 'workingMode'
  | 'stateStartedAt'
  | 'updatedAt'
  | 'interrupted'
  | 'sessionBoundary'
  | 'mainAgent'
  | 'providerSession'
>

/** What the queue needs to know of a chat. `asks` is what it asks the user, if it does. */
export function kinNightChatOf(row: StatusRow, asks: string | null): KinNightChat {
  const main = row.mainAgent
  const base = {
    since: row.stateStartedAt,
    seen: row.updatedAt,
    ...(row.providerSession?.id ? { session: row.providerSession.id } : {})
  }
  if (row.state === 'working') {
    // The chat ended its turn, but a command that it started still runs.
    return row.workingMode === 'monitoring'
      ? { ...base, is: 'background', since: main?.stateStartedAt ?? row.updatedAt }
      : { ...base, is: 'working' }
  }
  if (row.state !== 'done') {
    return { ...base, is: 'asks', line: asks ?? 'Waits for you' }
  }
  if (row.sessionBoundary) {
    return { ...base, is: 'new' }
  }
  if (row.interrupted || main?.outcome === 'cancellation') {
    return { ...base, is: 'stopped', line: 'You stopped it' }
  }
  if (main?.outcome === 'failure' || main?.outcome === 'interruption') {
    const limit = /rate_limit|usage limit/i.test(
      `${main.failure?.error ?? ''} ${main.failure?.message ?? ''}`
    )
    return limit
      ? { ...base, is: 'stopped', line: 'The usage limit stopped it' }
      : { ...base, is: 'failed', line: main.failure?.message || 'The chat ended with an error' }
  }
  return asks ? { ...base, is: 'asks', line: asks } : { ...base, is: 'done' }
}

type End = { state: 'done' | 'stuck' | 'failed'; why?: string }

/** How the running task ended; null while it runs. `missing`: how long its chat is not there. */
function endOf(
  task: KinNightTask,
  chat: KinNightChat | null,
  missing: number,
  now: number
): End | null {
  if (!task.began && (!chat || chat.is === 'new')) {
    return now - (task.startedAt ?? 0) > START_MS
      ? { state: 'failed', why: chat ? 'The chat did not get the task' : 'The chat did not start' }
      : null
  }
  if (!chat || chat.is === 'new') {
    return (chat ? now - chat.since : missing) > GONE_MS
      ? { state: 'stuck', why: 'The chat was closed' }
      : null
  }
  const age = now - chat.since
  switch (chat.is) {
    case 'working':
      return now - chat.seen > SILENT_MS
        ? { state: 'stuck', why: 'No sign of life for an hour' }
        : null
    case 'background':
      return age > BACKGROUND_MS
        ? { state: 'done', why: 'A command that it started still runs' }
        : null
    case 'asks':
      return age > ASKS_MS ? { state: 'stuck', why: chat.line } : null
    case 'stopped':
      return age > DONE_MS ? { state: 'stuck', why: chat.line } : null
    case 'failed':
      return age > DONE_MS ? { state: 'failed', why: chat.line } : null
    case 'done':
      return age > DONE_MS ? { state: 'done' } : null
  }
}

function replaced(night: KinNight, task: KinNightTask): KinNight {
  return { ...night, tasks: night.tasks.map((t) => (t.id === task.id ? task : t)) }
}

/** Only the newest results stay in the list. */
function withoutOldResults(night: KinNight): KinNight {
  const ended = night.tasks
    .filter((task) => task.endedAt !== undefined)
    .sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))
  const old = new Set(ended.slice(MAX_ENDED).map((task) => task.id))
  return old.size > 0 ? { ...night, tasks: night.tasks.filter((t) => !old.has(t.id)) } : night
}

type Facts = {
  now: number
  /** The chat of a task; null when it is not there. */
  chatOf: (task: KinNightTask) => KinNightChat | null
  /** How long the running task's chat is not there. */
  missing: number
}

function followed(task: KinNightTask, { now, chatOf, missing }: Facts): KinNightTask {
  const chat = chatOf(task)
  const began = task.began || (chat !== null && chat.is !== 'new')
  const session = chat?.session ?? task.session
  const seen: KinNightTask =
    began === (task.began ?? false) && session === task.session
      ? task
      : { ...task, ...(began ? { began: true } : {}), ...(session ? { session } : {}) }
  const end = endOf(seen, chat, missing, now)
  return end ? { ...seen, ...end, endedAt: now } : seen
}

/** The user answered a stuck chat, and it finished its work. */
function finishedLater(task: KinNightTask, { now, chatOf }: Facts): KinNightTask {
  const chat = chatOf(task)
  if (chat?.is !== 'done' || chat.since <= (task.endedAt ?? 0) || now - chat.since <= DONE_MS) {
    return task
  }
  return { ...task, state: 'done', why: '', endedAt: chat.since }
}

/** Follows the tasks whose chats work. The same object comes back when nothing changed. */
export function settleKinNight(night: KinNight, facts: Facts): KinNight {
  let next = night
  for (const task of night.tasks) {
    const now =
      task.state === 'running'
        ? followed(task, facts)
        : task.state === 'stuck'
          ? finishedLater(task, facts)
          : task
    if (now !== task) {
      next = replaced(next, now)
    }
  }
  return next === night ? night : withoutOldResults(next)
}

/** The task that starts now, if there is one. Null also when the night is over: `run` is null then. */
export function beginKinNight(
  night: KinNight,
  facts: { now: number; ram: KinNightRam | null; limit: KinNightLimit | null }
): { night: KinNight; start: KinNightTask | null; hold: KinNightHold } {
  const { now, ram, limit } = facts
  if (!night.run || runningKinNightTask(night)) {
    return { night, start: null, hold: null }
  }
  const next = night.tasks.find((task) => task.state === 'queued')
  if (!next || night.run.started >= night.max) {
    return { night: { ...night, run: null }, start: null, hold: null }
  }
  // After the reset the old number means nothing. An unknown limit does not stop the queue.
  const reset = limit?.resetsAt !== null && limit !== null && limit.resetsAt <= now
  if (limit && !reset && limit.usedPercent >= KIN_NIGHT_LIMIT_PERCENT) {
    return { night, start: null, hold: { kind: 'limit', ...limit } }
  }
  if (ram && ram.free < ram.needed) {
    return { night, start: null, hold: { kind: 'ram', ...ram } }
  }
  const start: KinNightTask = { ...next, state: 'running', startedAt: now }
  return {
    night: {
      ...replaced(night, start),
      run: { ...night.run, started: night.run.started + 1 }
    },
    start,
    hold: null
  }
}
