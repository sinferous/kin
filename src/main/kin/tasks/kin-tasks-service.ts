// Kin tasks: the Google Tasks in the Today column. The main process has the list; the renderer
// asks for a change by id.
import { shell } from 'electron'
import { z } from 'zod'
import {
  KIN_TASK_CHANNELS,
  type KinTask,
  type KinTaskChange,
  type KinTaskList,
  type KinTaskResult,
  type KinTasksState
} from '../../../shared/kin/kin-task-types'
import { KinGoogleError } from '../google/kin-google-api'
import { KinGoogleFeed } from '../google/kin-google-feed'
import { kinGoogleProject, kinGoogleToken } from '../google/kin-google-session'
import { KinSubscribers } from '../kin-subscribers'
import {
  addGoogleTask,
  changeGoogleTask,
  deleteGoogleTask,
  readKinTasks,
  tickGoogleTask
} from './kin-tasks-google'

const API_PAGE = 'https://console.cloud.google.com/apis/library/tasks.googleapis.com'

// The lengths are Google's own limits.
const Input = z.object({
  title: z.string().trim().min(1).max(1024),
  notes: z.string().trim().max(8192),
  due: z.iso.date().nullable()
})
const Id = z.string().min(1).max(1024)
const Change: z.ZodType<KinTaskChange> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('add'), listId: Id, input: Input }),
  z.object({ type: z.literal('change'), id: Id, input: Input.partial() }),
  z.object({ type: z.literal('done'), id: Id, done: z.boolean() }),
  z.object({ type: z.literal('delete'), id: Id })
])

const subscribers = new KinSubscribers<KinTasksState>(KIN_TASK_CHANNELS.update)
const feed = new KinGoogleFeed<{ lists: KinTaskList[]; tasks: KinTask[] }>({
  empty: { lists: [], tasks: [] },
  allowed: (access) => access.tasks,
  read: (now) => readKinTasks(kinGoogleToken, now),
  onUpdate: () => subscribers.send(currentState())
})

function currentState(): KinTasksState {
  const { on, data, lastSyncAt, error } = feed
  if (!on) {
    return { status: 'off' }
  }
  const apiOff = error instanceof KinGoogleError && error.reason === 'api-off'
  return { status: 'on', ...data, lastSyncAt, error: error?.message ?? null, apiOff }
}

/** Shows other versions of some tasks, before Google has them. */
function show(versions: readonly KinTask[]): void {
  const byId = new Map(versions.map((task) => [task.id, task]))
  feed.edit(({ lists, tasks }) => ({
    lists,
    tasks: tasks.map((task) => byId.get(task.id) ?? task)
  }))
}

/** Google does not say what it does to the parts, so Kin does them first and the task last. */
async function tick(task: KinTask, parts: readonly KinTask[], done: boolean): Promise<void> {
  const left = [...(done ? parts.filter((part) => part.doneAt === null) : []), task]
  const doneAt = done ? Date.now() : null
  show(left.map((each) => ({ ...each, doneAt })))
  try {
    while (left.length > 0) {
      await tickGoogleTask(kinGoogleToken, left[0], done)
      left.shift()
    }
  } catch (error) {
    show(left)
    throw error
  }
}

async function remove(task: KinTask, parts: readonly KinTask[]): Promise<void> {
  if (task.assigned) {
    throw new Error('Delete this task in the document or the chat that it comes from.')
  }
  for (const each of [...parts, task]) {
    try {
      await deleteGoogleTask(kinGoogleToken, each)
    } catch (error) {
      // Somebody deleted it already, so the user has what they want.
      if (!(error instanceof KinGoogleError) || error.reason !== 'gone') {
        throw error
      }
    }
  }
}

async function apply(change: KinTaskChange): Promise<void> {
  if (change.type === 'add') {
    return addGoogleTask(kinGoogleToken, change.listId, change.input)
  }
  const { tasks } = feed.data
  const task = tasks.find((each) => each.id === change.id)
  if (!task) {
    throw new KinGoogleError('gone', 'It is no longer in Google.')
  }
  const parts = tasks.filter((each) => each.parentId === task.id)
  switch (change.type) {
    case 'change':
      return changeGoogleTask(kinGoogleToken, task, change.input)
    case 'done':
      return tick(task, parts, change.done)
    case 'delete':
      return remove(task, parts)
  }
}

/** Except for a tick, which shows at once, the list is up to date before the answer. */
export async function changeKinTask(asked: unknown): Promise<KinTaskResult> {
  const change = Change.safeParse(asked)
  if (!change.success) {
    return { ok: false, message: 'This task is not complete.' }
  }
  try {
    await feed.change(() => apply(change.data))
  } catch (error) {
    return { ok: false, message: (error as Error).message }
  }
  if (change.data.type !== 'done') {
    await feed.sync()
  }
  return { ok: true }
}

export function getKinTasks(sender: Electron.WebContents): KinTasksState {
  subscribers.add(sender)
  return currentState()
}

export function refreshKinTasks(): Promise<void> {
  return feed.sync()
}

/** The page in Google Cloud Console that turns the Tasks API on. */
export function openKinTasksApiPage(): void {
  const project = kinGoogleProject()
  void shell.openExternal(project ? `${API_PAGE}?project=${project}` : API_PAGE)
}

/** Call once when the app is ready, after the Google session. */
export function startKinTasks(): void {
  feed.start()
}
