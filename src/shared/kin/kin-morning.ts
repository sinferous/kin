// Kin morning card: what the user reads after a night or a long absence. Made only from data that
// Kin has, so it uses no tokens.
import type { KinAway } from './kin-away'
import type { KinMeeting } from './kin-calendar-types'
import type { KinInboxRow } from './kin-inbox-rows'
import type { KinNight, KinNightTask } from './kin-night-queue'
import type { KinReminder } from './kin-reminder-types'
import type { KinTask } from './kin-task-types'
import { formatKinClock, kinDateText } from './kin-time'

const DAY_MS = 24 * 60 * 60_000

export type KinMorningRow = {
  id: string
  state: 'waits' | 'failed' | 'done'
  title: string
  /** What it waits for, or why it failed; '' when it is done. */
  why: string
  /** The chat's key in Kin; null when the chat is closed. */
  chat: string | null
}

export type KinMorning = {
  /** What needs the user comes first. */
  rows: KinMorningRow[]
  needs: number
  done: number
}

/** An open chat that is no helper of another chat, and that the user did not stop. */
export type KinMorningChat = {
  key: string
  name: string
  done: boolean
  /** When the chat got into this state. */
  at: number
}

export type KinMorningInput = {
  away: KinAway
  night: KinNight
  /** The list "Waiting for you". */
  waiting: readonly KinInboxRow[]
  chats: readonly KinMorningChat[]
  chatOf: (task: KinNightTask) => string | null
}

export function buildKinMorning(input: KinMorningInput): KinMorning {
  const { away } = input
  const waits = new Map(input.waiting.map((row) => [row.key, row]))
  const chats = new Map(input.chats.map((chat) => [chat.key, chat]))
  const seen = new Set<string>()
  const rows: KinMorningRow[] = []

  // The card before had everything until then.
  const after = Math.max(away.before, away.to - DAY_MS)
  for (const task of input.night.tasks) {
    if (task.endedAt === undefined || task.endedAt <= after) {
      continue
    }
    const key = input.chatOf(task)
    if (key) {
      seen.add(key)
    }
    const state = taskState(task, key ? chats.get(key) : undefined, key !== null && waits.has(key))
    if (state) {
      const line = (key && waits.get(key)?.line) || task.why || ''
      rows.push({
        id: task.id,
        state,
        title: task.text,
        why: state === 'done' ? '' : line,
        chat: key
      })
    }
  }
  for (const row of input.waiting) {
    if (!seen.has(row.key)) {
      rows.push({ id: row.id, state: 'waits', title: row.name, why: row.line, chat: row.key })
    }
  }
  for (const chat of input.chats) {
    const inTime = chat.at > away.from && chat.at <= away.to
    if (chat.done && inTime && !seen.has(chat.key) && !waits.has(chat.key)) {
      rows.push({ id: chat.key, state: 'done', title: chat.name, why: '', chat: chat.key })
    }
  }
  const order = { waits: 0, failed: 1, done: 2 }
  rows.sort((a, b) => order[a.state] - order[b.state])
  const done = rows.filter((row) => row.state === 'done').length
  return { rows, needs: rows.length - done, done }
}

/** The task as it is now: the user can have answered it already. Null: the chat works again. */
function taskState(
  task: KinNightTask,
  chat: KinMorningChat | undefined,
  waits: boolean
): KinMorningRow['state'] | null {
  if (waits) {
    return 'waits'
  }
  if (task.state === 'stuck') {
    const movedOn = chat !== undefined && chat.at > (task.endedAt ?? 0)
    return movedOn ? (chat.done ? 'done' : null) : 'waits'
  }
  return task.state === 'failed' ? 'failed' : 'done'
}

export function kinGreeting(at: number): string {
  const hour = new Date(at).getHours()
  return hour >= 4 && hour < 12 ? 'Good morning' : 'Welcome back'
}

function count(n: number, one: string): string {
  return n === 0 ? '' : `${n} ${one}${n === 1 ? '' : 's'}`
}

export type KinDay = {
  now: number
  /** Null when no calendar is connected. */
  meetings: readonly KinMeeting[] | null
  reminders: readonly KinReminder[]
  tasks: readonly KinTask[]
}

/** What the day still brings, in one line. */
export function kinDayLine({ now, meetings, reminders, tasks }: KinDay): string {
  const end = new Date(now).setHours(24, 0, 0, 0)
  const today = (meetings ?? []).filter((m) => m.startMs < end && m.endMs > now)
  const timed = today.filter((m) => !m.allDay).sort((a, b) => a.startMs - b.startMs)
  const next = timed.find((m) => m.startMs > now)
  const open = reminders.filter((r) => r.doneAt === null && r.dueAt < end)
  const due = open.filter((r) => r.dueAt >= now)
  const deadlines = due.filter((r) => r.kind === 'deadline').length
  const day = kinDateText(now)
  const openTasks = tasks.filter((t) => t.doneAt === null)
  const tasksToday = openTasks.filter((t) => t.due === day).length
  const lateTasks = openTasks.filter((t) => t.due !== null && t.due < day).length
  const late = open.length - due.length + lateTasks
  const parts = [
    count(timed.length, 'meeting'),
    next ? `${timed.length > 1 ? 'next at' : 'at'} ${formatKinClock(next.startMs)}` : '',
    count(today.length - timed.length, 'all-day event'),
    count(deadlines, 'deadline'),
    count(due.length - deadlines, 'reminder'),
    tasksToday > 0 ? `${count(tasksToday, 'task')} today` : '',
    late > 0 ? `${late} late` : ''
  ].filter(Boolean)
  if (parts.length > 0) {
    return parts.join(', ').replace(/^(1 meeting), at /, '$1 at ')
  }
  return meetings ? 'No meetings and nothing due' : 'Nothing due'
}
