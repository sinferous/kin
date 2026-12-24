// Kin: Google Tasks in the Today column, shared by main, preload and renderer.

export type KinTaskList = { id: string; title: string }

export type KinTask = {
  id: string
  listId: string
  title: string
  notes: string
  /** The day, as "2026-12-24". Google gives no time. */
  due: string | null
  doneAt: number | null
  /** The task that this one is a part of. */
  parentId: string | null
  /** From a document or a chat. A delete would take it away there too, so Kin does not do it. */
  assigned: boolean
}

export type KinTasksState =
  /** No sign-in, or one that does not permit tasks. */
  | { status: 'off' }
  | {
      status: 'on'
      lists: KinTaskList[]
      /** All open tasks and those done today, in Google's order: a task, then its parts. */
      tasks: KinTask[]
      /** Null: Kin has not read them yet. */
      lastSyncAt: number | null
      /** The last read failed; the tasks are the ones from before. */
      error: string | null
      /** The Tasks API is not turned on in the user's Google project. */
      apiOff: boolean
    }

export type KinTaskInput = { title: string; notes: string; due: string | null }

export type KinTaskChange =
  | { type: 'add'; listId: string; input: KinTaskInput }
  /** Only what the user changed, so a change on the phone at the same time stays. */
  | { type: 'change'; id: string; input: Partial<KinTaskInput> }
  /** With a task, its open parts are done too. */
  | { type: 'done'; id: string; done: boolean }
  /** With a task, its parts go too. */
  | { type: 'delete'; id: string }

export type KinTaskResult = { ok: true } | { ok: false; message: string }

export const KIN_TASK_CHANNELS = {
  state: 'kin:tasks:state',
  update: 'kin:tasks:update',
  refresh: 'kin:tasks:refresh',
  change: 'kin:tasks:change',
  openApiPage: 'kin:tasks:open-api-page'
} as const
