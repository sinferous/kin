// Kin tasks: the requests to Google Tasks. Kin reads all open tasks and those done today.
import type { KinTask, KinTaskInput, KinTaskList } from '../../../shared/kin/kin-task-types'
import { callKinGoogle, kinGoogleUrl, type KinGoogleToken } from '../google/kin-google-api'

const PAGE_SIZE = 100
// The cap keeps a broken page token from looping forever.
const MAX_PAGES = 10
const TASK_FIELDS = 'id,title,notes,status,due,completed,parent,position,assignmentInfo'

type GoogleTask = {
  id: string
  title?: string
  notes?: string
  status?: string
  due?: string
  completed?: string
  parent?: string
  position?: string
  assignmentInfo?: object
}

async function readAll<T>(
  token: KinGoogleToken,
  path: string[],
  params: Record<string, string>
): Promise<T[]> {
  const items: T[] = []
  let pageToken: string | undefined
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = kinGoogleUrl('tasks', ...path)
    url.search = new URLSearchParams({
      maxResults: String(PAGE_SIZE),
      ...params,
      ...(pageToken ? { pageToken } : {})
    }).toString()
    const answer = await callKinGoogle<{ items: T[]; nextPageToken: string }>('tasks', token, url)
    items.push(...(answer.items ?? []))
    pageToken = answer.nextPageToken
    if (!pageToken) {
      break
    }
  }
  return items
}

/** Each task, then its parts. A part whose task is not here stands alone. */
function inOrder(tasks: GoogleTask[]): GoogleTask[] {
  const place = (task: GoogleTask): string => task.position ?? ''
  const sorted = [...tasks].sort((a, b) => (place(a) < place(b) ? -1 : Number(place(a) > place(b))))
  const ids = new Set(sorted.map((task) => task.id))
  return sorted.flatMap((task) =>
    task.parent && ids.has(task.parent)
      ? []
      : [task, ...sorted.filter((part) => part.parent === task.id)]
  )
}

async function readList(token: KinGoogleToken, listId: string, today: Date): Promise<KinTask[]> {
  const read = (params: Record<string, string>): Promise<GoogleTask[]> =>
    readAll<GoogleTask>(token, ['lists', listId, 'tasks'], {
      fields: `nextPageToken,items(${TASK_FIELDS})`,
      showAssigned: 'true',
      ...params
    })
  const [open, done] = await Promise.all([
    read({ showCompleted: 'false' }),
    // Google hides the tasks that its own apps mark as done.
    read({ showCompleted: 'true', showHidden: 'true', completedMin: today.toISOString() })
  ])
  // Google does not say if `completedMin` leaves out the open tasks.
  const doneToday = done.filter((task) => task.status === 'completed')
  return inOrder([...open, ...doneToday]).map((task) => ({
    id: task.id,
    listId,
    title: task.title?.trim() ?? '',
    notes: task.notes ?? '',
    due: task.due?.slice(0, 10) ?? null,
    doneAt: task.status === 'completed' ? Date.parse(task.completed ?? '') || 0 : null,
    parentId: task.parent ?? null,
    assigned: task.assignmentInfo !== undefined
  }))
}

export async function readKinTasks(
  token: KinGoogleToken,
  now: number
): Promise<{ lists: KinTaskList[]; tasks: KinTask[] }> {
  const lists = await readAll<KinTaskList>(token, ['users', '@me', 'lists'], {
    fields: 'nextPageToken,items(id,title)'
  })
  const today = new Date(new Date(now).setHours(0, 0, 0, 0))
  const tasks: KinTask[] = []
  // One list after the other: many requests at the same time make Google refuse some.
  for (const { id } of lists) {
    tasks.push(...(await readList(token, id, today)))
  }
  return { lists, tasks }
}

function googleFields({ title, notes, due }: Partial<KinTaskInput>): object {
  return {
    ...(title === undefined ? {} : { title }),
    ...(notes === undefined ? {} : { notes }),
    ...(due === undefined ? {} : { due: due && `${due}T00:00:00.000Z` })
  }
}

type Place = Pick<KinTask, 'id' | 'listId'>

async function send(
  token: KinGoogleToken,
  method: 'POST' | 'PATCH' | 'DELETE',
  { listId, id }: { listId: string; id?: string },
  body?: object
): Promise<void> {
  const url = kinGoogleUrl('tasks', 'lists', listId, 'tasks', ...(id ? [id] : []))
  await callKinGoogle('tasks', token, url, { method, body })
}

/** Google puts a new task at the top of its list. */
export function addGoogleTask(
  token: KinGoogleToken,
  listId: string,
  { title, notes, due }: KinTaskInput
): Promise<void> {
  const input = { title, ...(notes ? { notes } : {}), ...(due ? { due } : {}) }
  return send(token, 'POST', { listId }, googleFields(input))
}

export function changeGoogleTask(
  token: KinGoogleToken,
  task: Place,
  input: Partial<KinTaskInput>
): Promise<void> {
  return send(token, 'PATCH', task, googleFields(input))
}

export function tickGoogleTask(token: KinGoogleToken, task: Place, done: boolean): Promise<void> {
  // An open task has no time of completion.
  const body = done ? { status: 'completed' } : { status: 'needsAction', completed: null }
  return send(token, 'PATCH', task, body)
}

export function deleteGoogleTask(token: KinGoogleToken, task: Place): Promise<void> {
  return send(token, 'DELETE', task)
}
