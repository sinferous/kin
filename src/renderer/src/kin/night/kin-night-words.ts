// Kin night queue: what the tab "Tonight" says.
import {
  isKinNightActive,
  tonightKinTasks,
  type KinNight,
  type KinNightTask
} from '../../../../shared/kin/kin-night-queue'
import type { KinNightHold } from '../../../../shared/kin/kin-night-rules'
import { formatKinClock } from '../../../../shared/kin/kin-time'

/** The big line at the top; null when there is nothing to say yet. */
export function kinNightHead(night: KinNight): { count: number; label: string } | null {
  const tonight = tonightKinTasks(night)
  const left = tonight.filter((t) => t.state === 'queued' || t.state === 'running').length
  if (left > 0) {
    const tasks = left === 1 ? 'task' : 'tasks'
    return {
      count: left,
      label: isKinNightActive(night) ? `${tasks} left` : `${tasks} for tonight`
    }
  }
  const done = tonight.filter((t) => t.state === 'done').length
  return tonight.length > 0
    ? { count: done, label: `of ${tonight.length} ${tonight.length === 1 ? 'task' : 'tasks'} done` }
    : null
}

const gigabytes = (bytes: number): string =>
  `${(bytes / 1024 ** 3).toFixed(1).replace('.0', '')} GB`

export function kinNightHoldText(hold: KinNightHold): string {
  if (!hold) {
    return ''
  }
  if (hold.kind === 'ram') {
    return `Waits for memory. ${gigabytes(hold.free)} is free, a new chat needs ${gigabytes(hold.needed)}.`
  }
  const again = hold.resetsAt ? ` It starts again at ${formatKinClock(hold.resetsAt)}.` : ''
  return `Waits. ${Math.round(hold.usedPercent)}% of the 5-hour limit is used.${again}`
}

const day = (at: number): string => new Date(at).toDateString()

/** What happened to a task, for the line under its text. */
export function kinNightTaskText(task: KinNightTask, now: number): string {
  const at = task.state === 'running' ? task.startedAt : task.endedAt
  if (task.state === 'queued' || at === undefined) {
    return ''
  }
  const date =
    day(at) === day(now)
      ? ''
      : `${new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, `
  const word = { running: 'Works since', done: 'Done at', stuck: 'Stuck at', failed: 'Failed at' }
  const why = task.why ? `: ${task.why}` : ''
  return `${word[task.state]} ${date}${formatKinClock(at)}${why}`
}
