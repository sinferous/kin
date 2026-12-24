// Kin night queue: the rules. One task at a time, each in its own new chat.

export const KIN_NIGHT_CHANNELS = {
  load: 'kin:night:load',
  save: 'kin:night:save',
  ram: 'kin:night:ram'
} as const

export type KinNightTaskState = 'queued' | 'running' | 'done' | 'stuck' | 'failed'

export type KinNightTask = {
  id: string
  text: string
  /** The workspace that the chat starts in. */
  workspace: string
  state: KinNightTaskState
  addedAt: number
  /** Why it is stuck or failed, in words for the user. */
  why?: string
  startedAt?: number
  endedAt?: number
  /** Where the chat is in Kin: its terminal tab, or its session. */
  place?: string
  /** The agent's own session: this finds the chat after a restart. */
  session?: string
  /** The chat got the task. */
  began?: true
}

export type KinNight = {
  /** The order in which they run. */
  tasks: KinNightTask[]
  /** The most tasks that one night starts. */
  max: number
  /** When the user last pressed Start; 0 when never. */
  since: number
  /** How many tasks this run started; null when the queue does not run. */
  run: { started: number } | null
}

/** Free memory in bytes, and what a new chat needs on this PC. */
export type KinNightRam = { free: number; needed: number }

export type KinNightLimit = { usedPercent: number; resetsAt: number | null }

export const KIN_NIGHT_MAX_TASKS = 20

const STATES: readonly unknown[] = ['queued', 'running', 'done', 'stuck', 'failed']

export function emptyKinNight(): KinNight {
  return { tasks: [], max: 5, since: 0, run: null }
}

export function kinNightMax(value: number): number {
  return Math.min(KIN_NIGHT_MAX_TASKS, Math.max(1, Math.round(value)))
}

/** The PC stays awake for this. */
export function isKinNightActive(night: KinNight): boolean {
  return night.run !== null || night.tasks.some((task) => task.state === 'running')
}

/** The tasks of this night: what is left, and what ended since the user pressed Start. */
export function tonightKinTasks(night: KinNight): KinNightTask[] {
  return night.tasks.filter((task) => (task.endedAt ?? Infinity) >= night.since)
}

export function runningKinNightTask(night: KinNight): KinNightTask | undefined {
  return night.tasks.find((task) => task.state === 'running')
}

function isTask(value: unknown): value is KinNightTask {
  const task = value as KinNightTask
  return (
    typeof task === 'object' &&
    task !== null &&
    typeof task.id === 'string' &&
    typeof task.text === 'string' &&
    typeof task.workspace === 'string' &&
    typeof task.addedAt === 'number' &&
    STATES.includes(task.state)
  )
}

/** What a file or a window sent; bad rows are left out. */
export function readKinNight(value: unknown): KinNight {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Partial<KinNight>
  const { run } = raw
  return {
    tasks: Array.isArray(raw.tasks) ? raw.tasks.filter(isTask) : [],
    max: typeof raw.max === 'number' && raw.max > 0 ? kinNightMax(raw.max) : emptyKinNight().max,
    since: typeof raw.since === 'number' ? raw.since : 0,
    run: run && typeof run.started === 'number' ? { started: run.started } : null
  }
}

/** The queue never starts by itself, and the chat of a running task ended with Kin. */
export function kinNightAfterRestart(night: KinNight, now: number): KinNight {
  return {
    ...night,
    run: null,
    tasks: night.tasks.map((task) =>
      task.state === 'running'
        ? { ...task, state: 'stuck', why: 'Kin was closed while it worked', endedAt: now }
        : task
    )
  }
}

/** Puts a task that did not end well back in the queue. */
export function requeueKinNightTask(night: KinNight, id: string): KinNight {
  const task = night.tasks.find((t) => t.id === id)
  if (!task || task.state === 'queued' || task.state === 'running') {
    return night
  }
  const { text, workspace, addedAt } = task
  return {
    ...night,
    tasks: [
      ...night.tasks.filter((t) => t.id !== id),
      { id, text, workspace, addedAt, state: 'queued' }
    ]
  }
}

/** One place up (-1) or down (1) between the queued tasks. */
export function moveKinNightTask(night: KinNight, id: string, step: -1 | 1): KinNight {
  const queued = night.tasks.filter((task) => task.state === 'queued')
  const from = queued.findIndex((task) => task.id === id)
  const other = queued[from + step]
  if (from === -1 || !other) {
    return night
  }
  const moved = queued[from]
  return {
    ...night,
    tasks: night.tasks.map((t) => (t.id === id ? other : t.id === other.id ? moved : t))
  }
}
